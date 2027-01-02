import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { googleCredentials } from "@/lib/google-sign-in";
import { isOwner, MAX_INVITATIONS, readInvitedEmail } from "@/lib/invitations";
import { getPrisma } from "@/lib/prisma";
import { readBoundedJsonRequest } from "@/lib/registration";

export const runtime = "nodejs";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Only the owner may change who is invited. */
async function asOwner(request: Request, change: (email: string) => Promise<NextResponse>) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return fail("Sign in first.", 401);
  try {
    if (!(await isOwner(getPrisma(), session.user.id))) return fail("Only the owner of this site can invite people.", 403);
    const body = await readBoundedJsonRequest(request, 2_048);
    const email = readInvitedEmail(body.ok && body.value && typeof body.value === "object" ? (body.value as Record<string, unknown>).email : null);
    if (!email) return fail("Enter a valid email address.", 400);
    return await change(email);
  } catch (error) {
    console.error("The invitation could not be changed.", error instanceof Error ? error.name : "UnknownError");
    return fail("Nothing was changed. Try again.", 500);
  }
}

export async function POST(request: Request) {
  if (!googleCredentials()) return fail("Invited people join with Google, which is not set up on this site.", 404);
  return asOwner(request, async (email) => {
    const database = getPrisma();
    if (await database.invitation.count() >= MAX_INVITATIONS) return fail(`You can invite up to ${MAX_INVITATIONS} people.`, 409);
    await database.invitation.upsert({ where: { email }, create: { email }, update: {} });
    return NextResponse.json({ invited: email }, { status: 201 });
  });
}

/** Stops the email from opening a new account. An account that already exists stays. */
export async function DELETE(request: Request) {
  return asOwner(request, async (email) => {
    await getPrisma().invitation.deleteMany({ where: { email } });
    return NextResponse.json({ removed: email });
  });
}
