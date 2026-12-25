import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { validateProfileInput } from "@/lib/profile";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
const MAX_BODY_BYTES = 4_096;

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in before updating your profile." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "The profile database is unavailable." }, { status: 503 });
  }

  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Profile request is too large." }, { status: 413 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a valid profile." }, { status: 400 });
  }
  const result = validateProfileInput(input);
  if (!result.ok) {
    return NextResponse.json({ errors: result.errors }, { status: 400 });
  }

  try {
    await getPrisma().user.update({
      where: { id: session.user.id },
      data: result.value,
      select: { id: true },
    });
    return NextResponse.json({ saved: true });
  } catch (error) {
    console.error("Profile could not be saved.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Profile could not be saved. Try again." }, { status: 500 });
  }
}
