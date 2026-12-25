import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/prisma";
import {
  isJsonObject,
  MAX_WEBHOOK_BODY_BYTES,
  parseGarminWebhookEnvelope,
} from "@/lib/garmin/webhook";

export const runtime = "nodejs";

function hasValidBearerToken(request: Request, expected: string) {
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  return (
    expectedBuffer.length === suppliedBuffer.length &&
    timingSafeEqual(expectedBuffer, suppliedBuffer)
  );
}

async function readJsonBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Request body is required.");
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_WEBHOOK_BODY_BYTES) {
      await reader.cancel();
      throw new RangeError("Request body exceeds the 1 MiB limit.");
    }
    chunks.push(value);
  }

  const bytes = Buffer.concat(chunks);
  try {
    return JSON.parse(bytes.toString("utf8")) as unknown;
  } catch {
    throw new SyntaxError("Request body must contain valid JSON.");
  }
}

export async function POST(request: Request) {
  const expectedToken = process.env.GARMIN_WEBHOOK_BEARER_TOKEN;
  if (!expectedToken) {
    return NextResponse.json({ error: "Webhook authentication is not configured." }, { status: 503 });
  }
  if (!hasValidBearerToken(request, expectedToken)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return NextResponse.json({ error: "Content-Type must be application/json." }, { status: 415 });
  }
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_WEBHOOK_BODY_BYTES) {
    return NextResponse.json({ error: "Request body exceeds the 1 MiB limit." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    const tooLarge = error instanceof RangeError;
    return NextResponse.json(
      { error: tooLarge ? "Request body exceeds the 1 MiB limit." : "Invalid JSON request body." },
      { status: tooLarge ? 413 : 400 },
    );
  }

  if (!isJsonObject(body)) {
    return NextResponse.json({ error: "Webhook body must be a JSON object." }, { status: 400 });
  }
  const envelope = parseGarminWebhookEnvelope(body);
  if (!envelope) {
    return NextResponse.json(
      { error: "Expected a ping envelope or a push envelope with eventId and payload." },
      { status: 400 },
    );
  }
  if (envelope.type === "ping") {
    return NextResponse.json({ status: "ok", type: "ping" });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  const result = await getPrisma().garminWebhookEvent.createMany({
    data: [
      {
        providerEventId: envelope.eventId,
        eventType: envelope.type,
        payload: envelope.payload,
      },
    ],
    skipDuplicates: true,
  });
  return NextResponse.json(
    { status: "accepted", duplicate: result.count === 0 },
    { status: result.count === 0 ? 200 : 202 },
  );
}
