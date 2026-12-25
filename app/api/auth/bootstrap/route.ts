import { hash } from "bcryptjs";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { checkAuthAttempt, getClientIpFromHeaders } from "@/lib/auth-rate-limit";
import { getPrisma } from "@/lib/prisma";
import {
  isOwnerBootstrapTokenConfigured,
  matchesOwnerBootstrapToken,
  OWNER_BOOTSTRAP_CLAIM_ID,
  parseRegistrationInput,
  isPublicRegistrationEnabled,
  readBoundedJsonRequest,
} from "@/lib/registration";

export const runtime = "nodejs";
const MAX_BODY_BYTES = 8_192;

export async function POST(request: Request) {
  if (isPublicRegistrationEnabled()) {
    return NextResponse.json({ error: "Owner setup is available only while public registration is closed." }, { status: 404 });
  }
  const expectedToken = process.env.OWNER_BOOTSTRAP_TOKEN;
  if (!isOwnerBootstrapTokenConfigured(expectedToken)) {
    return NextResponse.json({ error: "Owner setup is unavailable." }, { status: 404 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Owner setup is unavailable until the database is configured." }, { status: 503 });
  }
  const requestBody = await readBoundedJsonRequest(request, MAX_BODY_BYTES);
  if (!requestBody.ok) {
    return NextResponse.json(
      { error: requestBody.reason === "too-large" ? "Owner setup request is too large." : "Enter a valid owner setup form." },
      { status: requestBody.reason === "too-large" ? 413 : 400 },
    );
  }
  const body = requestBody.value;

  const record = body && typeof body === "object" && !Array.isArray(body)
    ? body as Record<string, unknown>
    : {};
  const email = typeof record.email === "string" && record.email.length <= 254
    ? record.email.trim().toLowerCase()
    : "";
  let allowed: boolean;
  try {
    allowed = await checkAuthAttempt({
      kind: "owner-bootstrap",
      email,
      clientIp: getClientIpFromHeaders(request.headers),
    });
  } catch (error) {
    console.error("Owner setup rate limiting is unavailable.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Owner setup is temporarily unavailable." }, { status: 503 });
  }
  if (!allowed) {
    return NextResponse.json({ error: "Too many setup attempts. Try again in 15 minutes." }, { status: 429 });
  }

  const providedToken = typeof record.bootstrapToken === "string" ? record.bootstrapToken : "";
  if (!matchesOwnerBootstrapToken(providedToken, expectedToken)) {
    return NextResponse.json({ error: "Owner setup could not be authorized." }, { status: 401 });
  }

  const parsed = parseRegistrationInput(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const database = getPrisma();
    const passwordHash = await hash(parsed.value.password, 12);
    await database.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          email: parsed.value.email,
          name: parsed.value.name,
          passwordHash,
        },
        select: { id: true },
      });
      await transaction.ownerBootstrapClaim.create({
        data: { id: OWNER_BOOTSTRAP_CLAIM_ID, userId: user.id },
      });
    });
    return NextResponse.json({ created: true }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "Owner setup is already complete or the email is already in use." },
        { status: 409 },
      );
    }
    console.error("Owner account could not be created.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Owner account could not be created. Try again later." }, { status: 500 });
  }
}
