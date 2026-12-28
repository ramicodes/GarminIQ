import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { importGarminHistory } from "@/lib/garmin/runner";
import { GarminSyncError } from "@/lib/garmin/sync";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Imports a batch of history. Callers repeat the request until `complete` is true. */
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in before importing Garmin history." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "The database is not configured." }, { status: 503 });
  }

  try {
    return NextResponse.json(await importGarminHistory(getPrisma(), session.user.id));
  } catch (error) {
    if (error instanceof GarminSyncError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Garmin history import failed.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Garmin history could not be imported. Try again later." }, { status: 500 });
  }
}
