import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { HealthSyncError, syncGoogleHealth } from "@/lib/google-health/sync";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Syncs recent days and part of the past year. `?again=1` starts the past year over. */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in before syncing." }, { status: 401 });
  try {
    const again = new URL(request.url).searchParams.get("again") === "1";
    return NextResponse.json(await syncGoogleHealth(getPrisma(), session.user.id, { again }));
  } catch (error) {
    if (error instanceof HealthSyncError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Google Health sync failed.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Google Health data could not be synced. Try again later." }, { status: 500 });
  }
}
