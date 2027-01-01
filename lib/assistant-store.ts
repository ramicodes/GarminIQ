import { Prisma, type PrismaClient } from "@prisma/client";
import type { ModelMessage } from "ai";
import { MAX_QUESTION_LENGTH, type AssistantMessage } from "@/lib/assistant";
import { dateFromKey } from "@/lib/dates";

/** Keeps the cost of one account predictable. */
export const DAILY_QUESTIONS = 40;
/** Every question sends the conversation again, so long ones get slower and dearer. */
export const MAX_QUESTIONS_PER_CONVERSATION = 25;
const TITLE_LENGTH = 70;
const LISTED = 30;

const ID = /^[A-Za-z0-9_-]{8,64}$/;
export interface Question { conversationId: string; messageId: string; text: string }

export function readQuestion(input: unknown): Question | null {
  if (!input || typeof input !== "object") return null;
  const { conversationId, messageId, text } = input as Record<string, unknown>;
  if (typeof conversationId !== "string" || !ID.test(conversationId) || typeof messageId !== "string" || !ID.test(messageId) || typeof text !== "string") return null;
  const question = text.trim();
  return question && question.length <= MAX_QUESTION_LENGTH ? { conversationId, messageId, text: question } : null;
}

/** Counts a question against the day and returns whether it is still within the limit. */
export async function countQuestion(database: PrismaClient, userId: string, today: string, limit = DAILY_QUESTIONS): Promise<boolean> {
  const day = dateFromKey(today);
  const { questions } = await database.assistantUsage.upsert({
    where: { userId_day: { userId, day } },
    create: { userId, day, questions: 1 },
    update: { questions: { increment: 1 } },
    select: { questions: true },
  });
  return questions <= limit;
}

export const textOf = (message: Pick<AssistantMessage, "parts">) =>
  message.parts.flatMap((part) => (part.type === "text" ? part.text.trim() : [])).filter(Boolean).join("\n\n");

/** Earlier turns go to the model as plain text. Readings are looked up afresh, so an old conversation never argues from old data. */
export function toModelMessages(messages: readonly AssistantMessage[]): ModelMessage[] {
  return messages.flatMap((message): ModelMessage[] => {
    const content = textOf(message);
    return content ? [{ role: message.role === "user" ? "user" : "assistant", content }] : [];
  });
}

/** Looked-up readings aren't kept a second time; the page shows only what was looked up. */
export function withoutReadings(message: AssistantMessage): AssistantMessage {
  const parts = message.parts.flatMap((part): object[] => {
    if (part.type === "text") return [{ type: part.type, text: part.text }];
    if (!part.type.startsWith("tool-") || !("state" in part) || part.state !== "output-available") return [];
    return [{ type: part.type, toolCallId: part.toolCallId, state: part.state, input: part.input, output: "" }];
  });
  return { id: message.id, role: message.role, parts: parts as AssistantMessage["parts"] };
}

const toJson = (messages: readonly AssistantMessage[]) => messages as unknown as Prisma.InputJsonValue;

export async function loadConversation(database: PrismaClient, userId: string, id: string): Promise<AssistantMessage[] | null> {
  const row = await database.assistantConversation.findFirst({ where: { id, userId }, select: { messages: true } });
  return row && (row.messages as unknown as AssistantMessage[]);
}

export const listConversations = (database: PrismaClient, userId: string) =>
  database.assistantConversation.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, take: LISTED, select: { id: true, title: true, updatedAt: true } });

/** Saves the question and returns the conversation up to it. Asking the same message again replaces it and what followed. */
export async function addQuestion(database: PrismaClient, userId: string, { conversationId: id, messageId, text }: Question): Promise<AssistantMessage[] | "full" | "taken"> {
  const stored = await loadConversation(database, userId, id);
  const repeated = stored?.findIndex((message) => message.id === messageId) ?? -1;
  const earlier = repeated >= 0 ? stored!.slice(0, repeated) : stored ?? [];
  if (earlier.filter(({ role }) => role === "user").length >= MAX_QUESTIONS_PER_CONVERSATION) return "full";
  const messages: AssistantMessage[] = [...earlier, { id: messageId, role: "user", parts: [{ type: "text", text }] }];
  if (stored) {
    await database.assistantConversation.updateMany({ where: { id, userId }, data: { messages: toJson(messages) } });
    return messages;
  }
  const title = text.replace(/\s+/g, " ");
  try {
    await database.assistantConversation.create({
      data: { id, userId, title: title.length > TITLE_LENGTH ? `${title.slice(0, TITLE_LENGTH - 1).trimEnd()}…` : title, messages: toJson(messages) },
      select: { id: true },
    });
    return messages;
  } catch (error) {
    // The id belongs to another account, or the same question arrived twice at once.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return "taken";
    throw error;
  }
}

/** Adds the answer. A conversation deleted in the meantime stays deleted. */
export async function saveAnswer(database: PrismaClient, userId: string, id: string, messages: readonly AssistantMessage[]): Promise<void> {
  await database.assistantConversation.updateMany({ where: { id, userId }, data: { messages: toJson(messages.map(withoutReadings)) } });
}

export async function deleteConversation(database: PrismaClient, userId: string, id: string): Promise<boolean> {
  return (await database.assistantConversation.deleteMany({ where: { id, userId } })).count === 1;
}

/** Turning the assistant off also deletes its conversations. */
export async function setAgreement(database: PrismaClient, userId: string, provider: string | null): Promise<void> {
  await database.$transaction([
    database.user.update({ where: { id: userId }, data: { assistantAgreedTo: provider }, select: { id: true } }),
    ...(provider ? [] : [database.assistantConversation.deleteMany({ where: { userId } })]),
  ]);
}
