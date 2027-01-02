import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { confirmPassword } from "@/lib/confirm-password";
import { withdrawalOf } from "@/lib/google-health/sync";
import { isRecentSignIn } from "@/lib/google-sign-in";
import { getPrisma } from "@/lib/prisma";
import { readBoundedJsonRequest } from "@/lib/registration";
import { deleteAccount, deleteImportedData } from "@/lib/user-data";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Deletes imported data or the whole account. Both need the password, so an open browser is not enough.
 * Accounts without a password need a Google sign-in from the last few minutes instead.
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in before deleting data." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "The database is not configured." }, { status: 503 });
  }
  const body = await readBoundedJsonRequest(request, 2_048);
  const input = body.ok && body.value && typeof body.value === "object" ? body.value as Record<string, unknown> : {};
  const { scope, password } = input;
  if (scope !== "imported" && scope !== "account") {
    return NextResponse.json({ error: "Choose what to delete." }, { status: 400 });
  }

  const database = getPrisma();
  const userId = session.user.id;
  try {
    const user = await database.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true } });
    if (!user) return NextResponse.json({ error: "This account no longer exists." }, { status: 401 });
    if (user.passwordHash) {
      if (typeof password !== "string" || !password) {
        return NextResponse.json({ error: "Enter your password." }, { status: 400 });
      }
      const result = await confirmPassword({ email: user.email, passwordHash: user.passwordHash }, password, "deletion", request.headers);
      if (result === "limited") return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
      if (result === "wrong") return NextResponse.json({ error: "That password is not correct. Nothing was deleted." }, { status: 403 });
    } else if (!isRecentSignIn(session.signedInAt)) {
      return NextResponse.json({ error: "Nothing was deleted. Reload the page and confirm with Google again." }, { status: 403 });
    }
    const withdraw = await withdrawalOf(database, userId);
    await (scope === "account" ? deleteAccount : deleteImportedData)(database, userId);
    await withdraw();
    return NextResponse.json({ deleted: scope });
  } catch (error) {
    console.error("Data could not be deleted.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Nothing was deleted. Try again." }, { status: 500 });
  }
}
