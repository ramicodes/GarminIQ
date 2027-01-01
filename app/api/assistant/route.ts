import { APICallError, createUIMessageStreamResponse, generateId, streamText, toUIMessageStream } from "ai";
import { NextResponse } from "next/server";
import { assistantInstructions, assistantTools, MAX_ANSWER_TOKENS, stopAfterSteps, type AssistantMessage } from "@/lib/assistant";
import { loadAssistantData } from "@/lib/assistant-context";
import { createModel } from "@/lib/assistant-model";
import { handleAssistantRequest, refuse } from "@/lib/assistant-request";
import { addQuestion, countQuestion, DAILY_QUESTIONS, readQuestion, saveAnswer, setAgreement, toModelMessages } from "@/lib/assistant-store";
import { readBoundedJsonRequest } from "@/lib/registration";

export const runtime = "nodejs";
export const maxDuration = 120;
const ANSWER_TIMEOUT_MS = 110_000;

/** Asks one question and streams the answer. */
export async function POST(request: Request) {
  return handleAssistantRequest(async ({ database, userId, today, agreedTo, provider }) => {
    if (agreedTo !== provider.id) return refuse("Turn the assistant on first.", 403);
    const body = await readBoundedJsonRequest(request, 16_384);
    const question = body.ok ? readQuestion(body.value) : null;
    if (!question) return refuse("The question could not be read. Keep it under 1,500 characters.", 400);
    if (!(await countQuestion(database, userId, today))) return refuse(`That was ${DAILY_QUESTIONS} questions today, which is the limit. It resets at midnight.`, 429);
    const [data, messages] = await Promise.all([loadAssistantData(database, userId), addQuestion(database, userId, question)]);
    if (!data) return refuse("This account no longer exists.", 401);
    if (messages === "full") return refuse("This conversation is long enough to slow the answers down. Start a new one to continue.", 409);
    if (messages === "taken") return refuse("This conversation could not be continued. Start a new one.", 409);

    const result = streamText({
      model: createModel(provider),
      // Marked so that the steps of one answer, and quick follow-ups, reuse it at a lower price.
      instructions: { role: "system", content: assistantInstructions(data), providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } } },
      messages: toModelMessages(messages),
      tools: assistantTools(data),
      stopWhen: stopAfterSteps,
      maxOutputTokens: MAX_ANSWER_TOKENS,
      providerOptions: provider.options,
      timeout: ANSWER_TIMEOUT_MS,
      onError: ({ error }) => logFailure(error),
    });
    // Finishes and saves the answer even if the page is closed.
    void result.consumeStream();
    return createUIMessageStreamResponse({
      stream: toUIMessageStream<ReturnType<typeof assistantTools>, AssistantMessage>({
        stream: result.stream,
        originalMessages: messages,
        generateMessageId: generateId,
        sendReasoning: false,
        onError: () => "The assistant could not finish its answer. Try again in a moment.",
        onEnd: ({ messages: finished }) => saveAnswer(database, userId, question.conversationId, finished),
      }),
    });
  });
}

/** Records the person's agreement to send their data to the provider shown on the page. */
export async function PUT() {
  return handleAssistantRequest(async ({ database, userId, provider }) => {
    await setAgreement(database, userId, provider.id);
    return NextResponse.json({ ok: true });
  });
}

/** Turns the assistant off and deletes its conversations. */
export async function DELETE() {
  return handleAssistantRequest(async ({ database, userId }) => {
    await setAgreement(database, userId, null);
    return NextResponse.json({ ok: true });
  });
}

/** Never logs the message of an error, because it can repeat the question or readings. */
function logFailure(error: unknown) {
  console.error("Assistant answer failed.", error instanceof Error ? error.name : "UnknownError", APICallError.isInstance(error) ? error.statusCode : "");
}
