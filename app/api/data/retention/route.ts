import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { readBoundedJsonRequest } from "@/lib/registration";
import { changeRetention, isRetentionDays } from "@/lib/retention";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Without `confirm`, a limit that would delete stored data is not saved; the reply says what it would delete. */
export async function PUT(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in before changing how long data is kept." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "The database is not configured." }, { status: 503 });
  }
  const body = await readBoundedJsonRequest(request, 1_024);
  const input = body.ok && body.value && typeof body.value === "object" ? body.value as Record<string, unknown> : {};
  // An absent value must not be read as "no limit".
  if (!("retentionDays" in input) || !isRetentionDays(input.retentionDays)) {
    return NextResponse.json({ error: "Choose how long to keep your data." }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await changeRetention(getPrisma(), session.user.id, input.retentionDays, input.confirm === true),
    );
  } catch (error) {
    console.error("Data retention could not be changed.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "The setting could not be saved. Nothing was deleted." }, { status: 500 });
  }
}
