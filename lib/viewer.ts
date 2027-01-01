import type { PrismaClient } from "@prisma/client";
import { getServerSession } from "next-auth";
import { assistantFor } from "@/lib/assistant-model";
import { authOptions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

/** Whose readings a dashboard page shows, and where they come from. */
export interface Viewer {
  database: PrismaClient;
  userId: string;
  /** Whether they may use the assistant, which costs money for every question. Never true in the demo. */
  assistant: boolean;
}

export async function signedInViewer(): Promise<Viewer | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.id ? { database: getPrisma(), userId: session.user.id, assistant: Boolean(assistantFor(session.user.email)) } : null;
}
