import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { confirmPassword } from "@/lib/confirm-password";
import { startGoogleLinkRequest } from "@/lib/google-link";
import { GOOGLE, googleCredentials } from "@/lib/google-sign-in";
import { getPrisma } from "@/lib/prisma";
import { readBoundedJsonRequest } from "@/lib/registration";

export const runtime = "nodejs";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Runs the change once the person has given their password. Without one, Google is the only way in and stays. */
async function withPassword(request: Request, change: (userId: string) => Promise<NextResponse>) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return fail("Sign in first.", 401);
  const body = await readBoundedJsonRequest(request, 2_048);
  const password = body.ok && body.value && typeof body.value === "object"
    ? (body.value as Record<string, unknown>).password
    : undefined;
  if (typeof password !== "string" || !password) return fail("Enter your password.", 400);
  try {
    const user = await getPrisma().user.findUnique({
      where: { id: session.user.id },
      select: { email: true, passwordHash: true },
    });
    if (!user) return fail("This account no longer exists.", 401);
    if (!user.passwordHash) return fail("This account signs in with Google only, so Google can't be changed.", 409);
    const result = await confirmPassword({ email: user.email, passwordHash: user.passwordHash }, password, "sign-in-change", request.headers);
    if (result === "limited") return fail("Too many attempts. Try again in 15 minutes.", 429);
    if (result === "wrong") return fail("That password is not correct.", 403);
    return await change(session.user.id);
  } catch (error) {
    console.error("The sign-in method could not be changed.", error instanceof Error ? error.name : "UnknownError");
    return fail("Nothing was changed. Try again.", 500);
  }
}

/** Allows the next Google sign-in from this browser to be added to the account. */
export async function POST(request: Request) {
  if (!googleCredentials()) return fail("Google sign-in is not set up on this site.", 404);
  return withPassword(request, async (userId) => {
    await startGoogleLinkRequest(userId);
    return NextResponse.json({ ready: true });
  });
}

export async function DELETE(request: Request) {
  return withPassword(request, async (userId) => {
    await getPrisma().signInIdentity.deleteMany({ where: { userId, provider: GOOGLE } });
    return NextResponse.json({ removed: true });
  });
}
