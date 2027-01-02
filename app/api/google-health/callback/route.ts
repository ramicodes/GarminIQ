import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { localDateKey } from "@/lib/dates";
import { checkLinked, exchangeCode, GOOGLE_HEALTH_SCOPES, googleHealthCredentials, GoogleHealthError, redirectAddress, revokeAccess } from "@/lib/google-health/api";
import { takeHealthLink } from "@/lib/google-health/link";
import { saveHealthConnection, sourceConflict } from "@/lib/google-health/sync";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function connect(request: Request): Promise<"connected" | "cancelled" | "failed" | "partial" | "not-linked" | "signed-out"> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return "signed-out";
  const userId = session.user.id;
  const query = new URL(request.url).searchParams;
  const link = await takeHealthLink(userId, query.get("state"));
  const credentials = googleHealthCredentials();
  if (!link || !credentials) return "failed";
  const code = query.get("code");
  if (!code) return query.get("error") === "access_denied" ? "cancelled" : "failed";

  const access = await exchangeCode(credentials, { code, verifier: link.verifier, redirectUri: redirectAddress(request.url) });
  const withdraw = async () => { await revokeAccess(access.refreshToken ?? access.accessToken); };
  // Google lets people untick single permissions.
  if (GOOGLE_HEALTH_SCOPES.some((scope) => !access.scopes.includes(scope))) {
    await withdraw();
    return "partial";
  }
  try {
    await checkLinked(access.accessToken);
  } catch (error) {
    await withdraw();
    if (error instanceof GoogleHealthError && error.problem === "not-linked") return "not-linked";
    throw error;
  }
  const database = getPrisma();
  if (!access.refreshToken || await sourceConflict(database, userId)) {
    await withdraw();
    return "failed";
  }
  const { timeZone } = await database.user.findUniqueOrThrow({ where: { id: userId }, select: { timeZone: true } });
  await saveHealthConnection(database, userId, access.refreshToken, localDateKey(new Date(), timeZone));
  return "connected";
}

/** Google sends the person back here after they allow or refuse access. */
export async function GET(request: Request) {
  const result = await connect(request).catch((error: unknown) => {
    console.error("Google Health could not be connected.", error instanceof GoogleHealthError ? error.problem : error instanceof Error ? error.name : "UnknownError");
    return "failed" as const;
  });
  const base = redirectAddress(request.url);
  return NextResponse.redirect(new URL(result === "signed-out" ? "/sign-in" : `/dashboard/settings?health=${result}#google-health`, base));
}
