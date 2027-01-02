import { randomBytes } from "node:crypto";
import { decode, encode } from "next-auth/jwt";
import { cookies } from "next/headers";

const COOKIE = "google-health";
/** Keeps this token from being accepted as a session, and the other way round. */
const SALT = "google-health";
const MAX_AGE_SECONDS = 10 * 60;
const PATH = "/api/google-health";

const secret = () => {
  const value = process.env.NEXTAUTH_SECRET;
  if (!value) throw new Error("NEXTAUTH_SECRET is required.");
  return value;
};

/** Remembers in this browser, encrypted, which account is connecting and the secrets Google's answer must match. */
export async function startHealthLink(userId: string) {
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  (await cookies()).set(COOKIE, await encode({ token: { sub: userId, state, verifier }, secret: secret(), salt: SALT, maxAge: MAX_AGE_SECONDS }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: PATH,
    maxAge: MAX_AGE_SECONDS,
  });
  return { state, verifier };
}

/** The request this answer belongs to, or null. Works once. */
export async function takeHealthLink(userId: string, state: string | null): Promise<{ verifier: string } | null> {
  const store = await cookies();
  const value = store.get(COOKIE)?.value;
  if (!value) return null;
  store.set(COOKIE, "", { path: PATH, maxAge: 0 });
  const request = await decode({ token: value, secret: secret(), salt: SALT }).catch(() => null);
  return request?.sub === userId && state && request.state === state && typeof request.verifier === "string"
    ? { verifier: request.verifier }
    : null;
}
