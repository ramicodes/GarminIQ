import { compare } from "bcryptjs";
import { checkAuthAttempt, getClientIpFromHeaders, type AuthAttemptKind } from "@/lib/auth-rate-limit";

/** Checks the password again before a sensitive change, so an open browser is not enough. */
export async function confirmPassword(
  user: { email: string; passwordHash: string },
  password: string,
  kind: AuthAttemptKind,
  headers: Headers,
): Promise<"confirmed" | "wrong" | "limited"> {
  if (!(await checkAuthAttempt({ kind, email: user.email, clientIp: getClientIpFromHeaders(headers) }))) return "limited";
  return await compare(password, user.passwordHash) ? "confirmed" : "wrong";
}
