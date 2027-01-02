import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { localDateKey } from "@/lib/dates";
import { initialSyncState } from "@/lib/garmin/runner";
import { KEY_VALIDITY_DAYS } from "@/lib/garmin/status";
import { encryptGarminToken } from "@/lib/garmin/token-crypto";
import {
  exchangeGarminPersonalApiKey,
  GarminPersonalApiError,
} from "@/lib/garmin/personal-api";
import { lockSources, usesGoogleHealth } from "@/lib/google-health/sync";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
const MAX_BODY_BYTES = 8_192;
const usesOther = () => NextResponse.json(
  { error: "This account uses Google Health. Delete the imported data first, under Your data. An account uses one source." },
  { status: 409 },
);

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

  const validityDays = "validityDays" in body ? KEY_VALIDITY_DAYS.find((days) => days === body.validityDays) : undefined;
  if (!validityDays) {
    return NextResponse.json({ error: "Choose how long the key is valid." }, { status: 400 });
  }

  try {
    if (await usesGoogleHealth(getPrisma(), session.user.id)) {
      return usesOther();
    }
    const token = await exchangeGarminPersonalApiKey(body.apiKey);
    const database = getPrisma();
    const user = await database.user.findUniqueOrThrow({
      where: { id: session.user.id },
      select: { timeZone: true, garminConnection: { select: { historyStart: true } } },
    });
    const credentials = {
      accessTokenEncrypted: encryptGarminToken(token.accessToken),
      accessTokenExpiresAt: token.expiresAt,
      apiKeyEncrypted: encryptGarminToken(body.apiKey.trim()),
      apiKeyExpiresAt: new Date(Date.now() + validityDays * 86_400_000),
      connectedAt: new Date(),
      lastSyncError: null,
    };
    const initialState = initialSyncState(localDateKey(new Date(), user.timeZone));
    const saved = await database.$transaction(async (transaction) => {
      await lockSources(transaction, session.user.id);
      if (await usesGoogleHealth(transaction, session.user.id)) return false;
      await transaction.garminConnection.upsert({
        where: { userId: session.user.id },
        // Replacing a key keeps import progress.
        update: { ...credentials, ...(user.garminConnection?.historyStart ? {} : initialState) },
        create: { userId: session.user.id, ...credentials, ...initialState },
      });
      return true;
    });
    if (!saved) return usesOther();
    return NextResponse.json({ connected: true });
  } catch (error) {
    if (error instanceof GarminPersonalApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status ?? 502 });
    }
    console.error("Garmin connection could not be saved.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Garmin accepted the key, but the connection could not be saved." }, { status: 500 });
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

  const where = { userId: session.user.id };
  const database = getPrisma();
  await database.$transaction([
    database.garminConnection.deleteMany({ where }),
    database.garminSyncGap.deleteMany({ where }),
  ]);
  return NextResponse.json({ connected: false });
}
