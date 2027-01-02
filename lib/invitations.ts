import type { PrismaClient } from "@prisma/client";
import { OWNER_BOOTSTRAP_CLAIM_ID } from "@/lib/registration";

/** Google lets an app it has not reviewed reach 100 people, so more invitations could not be used. */
export const MAX_INVITATIONS = 100;

/** The account made in owner setup, or the first one on a copy that never used it. */
export async function isOwner(database: PrismaClient, userId: string): Promise<boolean> {
  const claim = await database.ownerBootstrapClaim.findUnique({ where: { id: OWNER_BOOTSTRAP_CLAIM_ID }, select: { userId: true } });
  if (claim) return claim.userId === userId;
  const first = await database.user.findFirst({ orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } });
  return first?.id === userId;
}

export function readInvitedEmail(value: unknown): string | null {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export async function isInvited(database: PrismaClient, email: string): Promise<boolean> {
  return Boolean(await database.invitation.findUnique({ where: { email: email.trim().toLowerCase() }, select: { email: true } }));
}

/** Everyone invited, and whether they have made their account yet. */
export async function listInvitations(database: PrismaClient) {
  const invitations = await database.invitation.findMany({ orderBy: { createdAt: "asc" }, select: { email: true } });
  const emails = invitations.map(({ email }) => email);
  const joined = new Set((await database.user.findMany({ where: { email: { in: emails } }, select: { email: true } })).map(({ email }) => email));
  return emails.map((email) => ({ email, joined: joined.has(email) }));
}
