import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { authorizeAddress, googleHealthCredentials, redirectAddress } from "@/lib/google-health/api";
import { startHealthLink } from "@/lib/google-health/link";
import { sourceConflict, withdrawalOf } from "@/lib/google-health/sync";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Answers with the Google page where the person gives access. */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return fail("Sign in first.", 401);
  const credentials = googleHealthCredentials();
  if (!credentials || !process.env.GARMIN_TOKEN_ENCRYPTION_KEY) return fail("Google Health is not set up on this site.", 404);
  try {
    const conflict = await sourceConflict(getPrisma(), session.user.id);
    if (conflict === "garmin") return fail("Disconnect Garmin and delete its imported data first. An account uses one source.", 409);
    if (conflict) return fail("This account holds data imported from Garmin. Delete the imported data first, under Your data.", 409);
    const { state, verifier } = await startHealthLink(session.user.id);
    return NextResponse.json({
      address: authorizeAddress({ clientId: credentials.clientId, redirectUri: redirectAddress(request.url), state, verifier }),
    });
  } catch (error) {
    console.error("Google Health could not be opened.", error instanceof Error ? error.name : "UnknownError");
    return fail("Google Health could not be opened. Try again.", 500);
  }
}

/** Disconnects, and withdraws the access at Google. Imported data stays. */
export async function DELETE() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return fail("Sign in first.", 401);
  try {
    const database = getPrisma();
    const withdraw = await withdrawalOf(database, session.user.id);
    await database.googleHealthConnection.deleteMany({ where: { userId: session.user.id } });
    await withdraw();
    return NextResponse.json({ connected: false });
  } catch (error) {
    console.error("Google Health could not be disconnected.", error instanceof Error ? error.name : "UnknownError");
    return fail("Google Health could not be disconnected. Try again.", 500);
  }
}
