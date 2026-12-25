import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { syncRecentGarminData } from "@/lib/garmin/runner";
import { GarminSyncError } from "@/lib/garmin/sync";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in before syncing Garmin data." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "The database is not configured." }, { status: 503 });
  }

  try {
    const result = await syncRecentGarminData(getPrisma(), session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof GarminSyncError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Garmin sync failed.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Garmin data could not be synced. Try again later." }, { status: 500 });
  }
}
