import { getServerSession } from "next-auth";
import { decode, encode } from "next-auth/jwt";
import { cookies } from "next/headers";

const COOKIE = "google-link";
/** Keeps this token from being accepted as a session, and the other way round. */
const SALT = "google-link";
const MAX_AGE_SECONDS = 5 * 60;

const secret = () => {
  const value = process.env.NEXTAUTH_SECRET;
  if (!value) throw new Error("NEXTAUTH_SECRET is required.");
  return value;
};

/** Remembers, for the trip to Google and back, that this account asked to add Google. */
export async function startGoogleLinkRequest(userId: string) {
  (await cookies()).set(COOKIE, await encode({ token: { sub: userId }, secret: secret(), salt: SALT, maxAge: MAX_AGE_SECONDS }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth",
    maxAge: MAX_AGE_SECONDS,
  });
}

/** The account that asked to add Google, if it is still the one signed in. Works once. */
export async function takeGoogleLinkRequest(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(COOKIE)?.value;
  if (!value) return null;
  store.set(COOKIE, "", { path: "/api/auth", maxAge: 0 });
  const requested = await decode({ token: value, secret: secret(), salt: SALT }).catch(() => null);
  if (!requested?.sub) return null;
  // Imported here because the sign-in options use this file.
  const { authOptions } = await import("@/lib/auth");
  const session = await getServerSession(authOptions);
  return session?.user?.id === requested.sub ? requested.sub : null;
}
