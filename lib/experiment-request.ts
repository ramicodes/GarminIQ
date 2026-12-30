import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { DEFAULT_TIME_ZONE, localDateKey } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";
import { readBoundedJsonRequest } from "@/lib/registration";

interface Context { database: ReturnType<typeof getPrisma>; userId: string; today: string; input: unknown }

/** Signs the person in, reads the request and answers failures the same way for every experiment action. */
export async function handleExperimentRequest(request: Request, action: (context: Context) => Promise<NextResponse>) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in again to continue." }, { status: 401 });
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: "The database is not configured." }, { status: 503 });
  let input: unknown = null;
  if (request.method !== "DELETE") {
    const body = await readBoundedJsonRequest(request, 2_048);
    if (!body.ok) return NextResponse.json({ error: "The request could not be read." }, { status: 400 });
    input = body.value;
  }
  try {
    const database = getPrisma();
    const user = await database.user.findUnique({ where: { id: session.user.id }, select: { timeZone: true } });
    if (!user) return NextResponse.json({ error: "This account no longer exists." }, { status: 401 });
    return await action({ database, userId: session.user.id, today: localDateKey(new Date(), user.timeZone || DEFAULT_TIME_ZONE), input });
  } catch (error) {
    console.error("Experiment request failed.", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "That could not be saved. Try again." }, { status: 500 });
  }
}
