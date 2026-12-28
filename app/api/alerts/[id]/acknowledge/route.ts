import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { acknowledgeAlert } from "@/lib/alert-store";
import { authOptions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in before changing alerts." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "The database is not configured." }, { status: 503 });
  }
  try {
    const { id } = await params;
    if (!(await acknowledgeAlert(getPrisma(), session.user.id, id))) {
      return NextResponse.json({ error: "This alert is no longer open." }, { status: 404 });
    }
    return NextResponse.json({ acknowledged: true });
  } catch (error) {
    console.error("Alert could not be acknowledged.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "The alert could not be updated. Try again." }, { status: 500 });
  }
}
