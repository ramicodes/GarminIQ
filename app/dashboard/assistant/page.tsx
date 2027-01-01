import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import { Assistant } from "@/components/dashboard/assistant/conversation";
import { TurnOn } from "@/components/dashboard/assistant/turn-on";
import { SetMood } from "@/components/visual/backdrop";
import { MAX_QUESTION_LENGTH } from "@/lib/assistant";
import { assistantFor } from "@/lib/assistant-model";
import { listConversations, loadConversation } from "@/lib/assistant-store";
import { authOptions } from "@/lib/auth";
import { formatDateKey, localDateKey } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const user = await database.user.findUnique({ where: { id: session.user.id }, select: { email: true, timeZone: true, assistantAgreedTo: true } });
  const provider = assistantFor(user?.email);
  if (!user || !provider) notFound();
  const { c, q } = await searchParams;
  const ready = user.assistantAgreedTo === provider.id;
  const [messages, conversations] = ready
    ? await Promise.all([typeof c === "string" ? loadConversation(database, session.user.id, c) : null, listConversations(database, session.user.id)])
    : [null, []];
  const id = messages && typeof c === "string" ? c : null;
  return (
    <div className="space-y-8">
      <SetMood mood="ready" />
      {!id && (
        <header>
          <h1 className="max-w-[18ch] text-4xl font-semibold tracking-[-0.035em] sm:text-6xl">Ask about your data.</h1>
          <p className="mt-4 max-w-[60ch] text-lg leading-7 text-muted">Talk through what your readings show, and what is worth changing.</p>
        </header>
      )}
      {ready ? (
        <Assistant
          // Each visit without a conversation starts an empty one.
          key={id ?? randomUUID()}
          id={id}
          messages={messages ?? []}
          items={conversations.map(({ id: item, title, updatedAt }) => ({ id: item, title, when: formatDateKey(localDateKey(updatedAt, user.timeZone), { month: "short", day: "numeric", year: "numeric" }) }))}
          draft={typeof q === "string" ? q.slice(0, MAX_QUESTION_LENGTH) : ""}
          maxLength={MAX_QUESTION_LENGTH}
          company={provider.company}
        />
      ) : <TurnOn company={provider.company} />}
    </div>
  );
}
