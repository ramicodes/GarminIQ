import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel, streamText } from "ai";

type ProviderOptions = Parameters<typeof streamText>[0]["providerOptions"];

interface Provider {
  /** Stored with the person's agreement, so changing the provider asks again. */
  id: "anthropic" | "openai";
  company: string;
  model: string;
  keyName: string;
  create: (apiKey: string) => LanguageModel;
  options: ProviderOptions;
}

/** The first one with a key answers. Model names and prices change, so check them when updating. */
const PROVIDERS: readonly Provider[] = [
  {
    id: "anthropic",
    company: "Anthropic",
    model: "claude-opus-5-6",
    keyName: "ANTHROPIC_API_KEY",
    create: (apiKey) => createAnthropic({ apiKey })("claude-opus-5-6"),
    options: { anthropic: { effort: "medium", fallbacks: "default" } },
  },
  {
    id: "openai",
    company: "OpenAI",
    model: "gpt-6.2-sol",
    keyName: "OPENAI_API_KEY",
    create: (apiKey) => createOpenAI({ apiKey })("gpt-6.2-sol"),
    // Without store: false, OpenAI keeps each answer in the account's history as well.
    options: { openai: { store: false, include: ["reasoning.encrypted_content"], reasoningEffort: "medium" } },
  },
];

type Environment = Record<string, string | undefined>;

export function assistantProvider(environment: Environment = process.env): Provider | null {
  return PROVIDERS.find(({ keyName }) => environment[keyName]?.trim()) ?? null;
}

/**
 * The assistant costs money for every question, so it is off for everyone except the accounts
 * named in ASSISTANT_ALLOWED_EMAILS. Demo visitors and new accounts never get it by default.
 */
export function assistantFor(email: string | null | undefined, environment: Environment = process.env): Provider | null {
  const allowed = (environment.ASSISTANT_ALLOWED_EMAILS ?? "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  return email && allowed.includes(email.trim().toLowerCase()) ? assistantProvider(environment) : null;
}

export const createModel = (provider: Provider, environment: Environment = process.env) =>
  provider.create(environment[provider.keyName]!.trim());
