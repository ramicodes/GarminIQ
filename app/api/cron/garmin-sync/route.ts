import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runScheduledSync } from "@/lib/garmin/runner";
import { getPrisma } from "@/lib/prisma";
import { runScheduledRetention } from "@/lib/retention";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16 || !timingSafeEqual(digest(supplied), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "The database is not configured." }, { status: 503 });
  }

  // Runs first and for every account, connected to Garmin or not.
  const retention = await runScheduledRetention(getPrisma());
  const summary = await runScheduledSync(getPrisma());
  return NextResponse.json({ ...summary, retention }, { status: summary.failed || retention.failed ? 500 : 200 });
}
