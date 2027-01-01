import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { assistantFor } from "@/lib/assistant-model";
import { authOptions } from "@/lib/auth";
import { localDateKey } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";

export const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

interface Context {
  database: ReturnType<typeof getPrisma>;
  userId: string;
  today: string;
  agreedTo: string | null;
  provider: NonNullable<ReturnType<typeof assistantFor>>;
}

/** Checks the sign-in and that this account may use the assistant before anything else runs. */
export async function handleAssistantRequest(action: (context: Context) => Promise<Response>): Promise<Response> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return refuse("Sign in again to continue.", 401);
  try {
    const database = getPrisma();
    // The email is read from the database, so the answer doesn't depend on an old sign-in.
    const user = await database.user.findUnique({ where: { id: session.user.id }, select: { email: true, timeZone: true, assistantAgreedTo: true } });
    const provider = assistantFor(user?.email);
    if (!user || !provider) return refuse("The assistant is not available for this account.", 403);
    return await action({ database, provider, userId: session.user.id, today: localDateKey(new Date(), user.timeZone), agreedTo: user.assistantAgreedTo });
  } catch (error) {
    console.error("Assistant request failed.", error instanceof Error ? error.name : "UnknownError");
    return refuse("The assistant could not answer. Try again.", 500);
  }
}
