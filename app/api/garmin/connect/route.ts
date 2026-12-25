import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { encryptGarminToken } from "@/lib/garmin/token-crypto";
import {
  exchangeGarminPersonalApiKey,
  GarminPersonalApiError,
} from "@/lib/garmin/personal-api";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
const MAX_BODY_BYTES = 8_192;

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in before connecting Garmin." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Garmin connection is unavailable until the database is configured." }, { status: 503 });
  }
  if (!process.env.GARMIN_TOKEN_ENCRYPTION_KEY) {
    return NextResponse.json({ error: "Token encryption is not configured on this server." }, { status: 503 });
  }

  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Connection request is too large." }, { status: 413 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a valid Garmin API key." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || !("apiKey" in body) || typeof body.apiKey !== "string") {
    return NextResponse.json({ error: "Enter a valid Garmin API key." }, { status: 400 });
  }

  try {
    const token = await exchangeGarminPersonalApiKey(body.apiKey);
    await getPrisma().garminConnection.upsert({
      where: { userId: session.user.id },
      update: {
        accessTokenEncrypted: encryptGarminToken(token.accessToken),
        accessTokenExpiresAt: token.expiresAt,
        connectedAt: new Date(),
      },
      create: {
        userId: session.user.id,
        accessTokenEncrypted: encryptGarminToken(token.accessToken),
        accessTokenExpiresAt: token.expiresAt,
      },
    });
    return NextResponse.json({
      connected: true,
      accessTokenExpiresAt: token.expiresAt?.toISOString() ?? null,
    });
  } catch (error) {
    if (error instanceof GarminPersonalApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status ?? 502 });
    }
    console.error("Garmin connection could not be saved.", error);
    return NextResponse.json({ error: "Garmin connected, but the access token could not be saved." }, { status: 500 });
  }
}

export async function DELETE() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in before managing Garmin connections." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  await getPrisma().garminConnection.deleteMany({ where: { userId: session.user.id } });
  return NextResponse.json({ connected: false });
}
