import { Prisma, type PrismaClient } from "@prisma/client";
import { isInvited } from "@/lib/invitations";

export const GOOGLE = "google";

/** Null hides every Google button, so a copy of the app works without a Google registration. */
export function googleCredentials(
  clientId = process.env.GOOGLE_CLIENT_ID,
  clientSecret = process.env.GOOGLE_CLIENT_SECRET,
) {
  const id = clientId?.trim();
  const secret = clientSecret?.trim();
  return id && secret ? { clientId: id, clientSecret: secret } : null;
}

/** People without a password confirm a deletion by signing in again; this is how long that counts. */
export const RECENT_SIGN_IN_MS = 10 * 60_000;

export function isRecentSignIn(signedInAt: number | undefined, now = Date.now()) {
  return typeof signedInAt === "number" && signedInAt <= now && now - signedInAt <= RECENT_SIGN_IN_MS;
}

export interface GoogleProfile {
  googleId: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

export type GoogleSignIn =
  | { ok: true; userId: string }
  | { ok: false; reason: "taken" | "closed" | "unverified" | "email-in-use" };

const isDuplicate = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/**
 * Finds, links or creates the account a Google sign-in belongs to.
 * An existing account is never matched by email: its owner adds Google from Settings while signed in.
 */
export async function resolveGoogleSignIn(
  database: PrismaClient,
  profile: GoogleProfile,
  { linkUserId, registrationOpen }: { linkUserId: string | null; registrationOpen: boolean },
): Promise<GoogleSignIn> {
  const find = () => database.signInIdentity.findUnique({
    where: { provider_providerAccountId: { provider: GOOGLE, providerAccountId: profile.googleId } },
    select: { userId: true },
  });
  const email = profile.email?.trim().toLowerCase() || null;
  const identity = { provider: GOOGLE, providerAccountId: profile.googleId, email };

  const known = await find();
  if (known) return linkUserId && known.userId !== linkUserId ? { ok: false, reason: "taken" } : { ok: true, userId: known.userId };

  if (linkUserId) {
    try {
      await database.signInIdentity.create({ data: { ...identity, userId: linkUserId } });
      return { ok: true, userId: linkUserId };
    } catch (error) {
      if (isDuplicate(error)) return { ok: false, reason: "taken" };
      throw error;
    }
  }

  const usable = email !== null && email.length <= 254 && profile.emailVerified;
  // An invitation counts only for an email Google has confirmed.
  if (!registrationOpen && !(usable && await isInvited(database, email))) return { ok: false, reason: "closed" };
  if (!usable) return { ok: false, reason: "unverified" };
  try {
    const user = await database.user.create({
      data: { email, name: profile.name?.trim().slice(0, 80) || null, signInIdentities: { create: identity } },
      select: { id: true },
    });
    return { ok: true, userId: user.id };
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    // Two sign-ins at the same moment create one account; any other clash is an account with this email.
    const created = await find();
    return created ? { ok: true, userId: created.userId } : { ok: false, reason: "email-in-use" };
  }
}
