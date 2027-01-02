import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runScheduledSync } from "@/lib/garmin/runner";
import { runScheduledHealthSync } from "@/lib/google-health/sync";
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

  const started = Date.now();
  // Runs first and for every account, connected or not.
  const retention = await runScheduledRetention(getPrisma());
  // Google Health goes first because its time is capped; a long Garmin history import may use what is left.
  const googleHealth = await runScheduledHealthSync(getPrisma());
  const summary = await runScheduledSync(getPrisma(), { budgetMs: 200_000 - (Date.now() - started) });
  return NextResponse.json({ ...summary, googleHealth, retention }, { status: summary.failed || googleHealth.failed || retention.failed ? 500 : 200 });
}
