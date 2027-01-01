"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, generateId } from "ai";
import { ArrowUp, FlaskConical, Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { AnswerText } from "@/components/dashboard/assistant/answer-text";
import { readFailure, sendAssistant } from "@/components/dashboard/assistant/request";
import { chip, pill } from "@/components/dashboard/experiments/request";
import { formatDateKey } from "@/lib/dates";
import type { AssistantMessage } from "@/lib/assistant";
import { measureName } from "@/lib/experiments";

const PAGE = "/dashboard/assistant";
const STARTERS = [
  "What should I work on first?",
  "Why is my readiness where it is today?",
  "How did last week compare with my usual?",
  "Is my sleep holding back my training?",
  "Am I fitter than a year ago?",
];

export interface ConversationItem { id: string; title: string; when: string }
type Part = AssistantMessage["parts"][number];

export function Assistant({ id: openId, messages: saved, items: savedItems, draft, maxLength, company }: {
  id: string | null;
  messages: AssistantMessage[];
  items: ConversationItem[];
  /** A question filled in by another page. It is never sent without the person. */
  draft: string;
  maxLength: number;
  company: string;
}) {
  const [id] = useState(() => openId ?? generateId());
  const [items, setItems] = useState(savedItems);
  const [text, setText] = useState(draft);
  const question = useRef<HTMLParagraphElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const transport = useMemo(() => new DefaultChatTransport<AssistantMessage>({
    api: "/api/assistant",
    prepareSendMessagesRequest: ({ id: conversationId, messages }) => {
      const asking = messages.findLast(({ role }) => role === "user")!;
      return { body: { conversationId, messageId: asking.id, text: asking.parts.map((part) => (part.type === "text" ? part.text : "")).join("") } };
    },
  }), []);
  const { messages, sendMessage, regenerate, status, error, clearError } = useChat<AssistantMessage>({ id, messages: saved, transport });
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => { if (draft) field.current?.focus(); }, [draft]);
  // A new question moves to the top once, and its answer grows below it without moving the page again.
  const lastQuestion = messages.findLastIndex(({ role }) => role === "user");
  const [opened] = useState(lastQuestion);
  const asked = lastQuestion > opened;
  useEffect(() => {
    if (!asked) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    question.current?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  }, [asked, lastQuestion]);

  function ask(value: string) {
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    clearError();
    void sendMessage({ text: trimmed });
    setText("");
    if (!messages.length) {
      // Reloading the page or sharing its address with yourself opens this conversation again.
      window.history.replaceState(null, "", `${PAGE}?c=${id}`);
      setItems([{ id, title: trimmed, when: "Today" }, ...items]);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    ask(text);
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0">
        {!messages.length && (
          <div className="flex flex-wrap gap-2.5">
            {STARTERS.map((item) => <button key={item} type="button" onClick={() => ask(item)} className={`${chip(false)} bg-surface/85 text-left`}>{item}</button>)}
          </div>
        )}
        <div role="log" aria-label="Conversation" aria-busy={busy} className="space-y-6">
          {messages.map((message, index) => (message.role === "user"
            ? <p key={message.id} ref={index === lastQuestion ? question : undefined} className="scroll-mt-24 ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-primary-soft px-5 py-3 text-[17px] leading-7">{message.parts.map((part) => (part.type === "text" ? part.text : ""))}</p>
            : <Answer key={message.id} parts={message.parts} working={busy && index === messages.length - 1} />))}
          {status === "submitted" && messages.at(-1)?.role === "user" && <Working>Reading your data…</Working>}
          {error && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-3xl bg-danger-soft px-5 py-4 text-danger">
              <span className="min-w-0 flex-1 basis-60 leading-7">{readFailure(error.message)}</span>
              <button type="button" onClick={() => { clearError(); void regenerate(); }} className={`${pill} border border-current`}>Try again</button>
            </div>
          )}
          {/* Room for the newest question to reach the top of the screen. */}
          {asked && messages.length > 2 && <div aria-hidden="true" className="h-[35vh]" />}
        </div>
        <div className="sticky bottom-24 z-10 mt-8 lg:bottom-6">
          <form method="post" onSubmit={submit} className="flex items-end gap-2 rounded-[28px] border border-muted bg-surface p-2 pl-5 shadow-card focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
            <label htmlFor="question" className="sr-only">Your question</label>
            <textarea
              id="question" ref={field} rows={Math.min(5, Math.max(1, Math.ceil(text.length / 60), text.split("\n").length))} maxLength={maxLength} value={text}
              placeholder="Ask about your data"
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                event.preventDefault();
                ask(text);
              }}
              className="min-w-0 flex-1 resize-none bg-transparent py-2.5 text-[17px] leading-7 outline-none placeholder:text-muted focus-visible:outline-none"
            />
            <button type="submit" aria-label="Ask" disabled={busy || !text.trim()} className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition-opacity disabled:opacity-40"><ArrowUp size={20} aria-hidden="true" /></button>
          </form>
        </div>
        <p className="mt-4 text-xs leading-5 text-muted">Written by AI from {company} using your readings. It can be wrong, and it is not medical advice.</p>
      </div>
      <Conversations items={items} current={messages.length ? id : null} company={company} />
    </div>
  );
}

function Working({ children }: { children: React.ReactNode }) {
  return <p role="status" className="animate-pulse text-muted">{children}</p>;
}

const day = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDateKey(value, { month: "short", day: "numeric", year: "numeric" }) : value);
const LOOKED_UP = { "tool-dailyReadings": "Daily readings", "tool-periodAverages": "Averages", "tool-sessions": "Sessions" } as const;
const isLookup = (part: Part): part is Extract<Part, { type: keyof typeof LOOKED_UP }> => part.type in LOOKED_UP;

function Answer({ parts, working }: { parts: Part[]; working: boolean }) {
  const lookups = parts.filter(isLookup).flatMap((part) => (part.input?.from && part.input.to && part.state !== "input-streaming" ? [{ key: part.toolCallId, text: `${LOOKED_UP[part.type]}, ${day(part.input.from)} to ${day(part.input.to)}` }] : []));
  const text = parts.flatMap((part) => (part.type === "text" && part.text.trim() ? part.text : []));
  const last = parts.at(-1);
  const experiment = parts.findLast((part) => part.type === "tool-suggestExperiment" && part.state === "output-available");
  return (
    <article aria-label="Answer" className="panel space-y-5 p-5 sm:p-7">
      {lookups.length > 0 && (
        <ul aria-label="Looked up" className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted">
          {lookups.map((item) => <li key={item.key} className="flex items-center gap-2"><Search size={14} aria-hidden="true" className="shrink-0" /> {item.text}</li>)}
        </ul>
      )}
      {text.map((part, index) => <AnswerText key={index} text={part} />)}
      {working && last?.type !== "text" && <Working>Working it out…</Working>}
      {!working && !text.length && <p className="leading-7 text-muted">No answer came back. Try asking in another way.</p>}
      {!working && experiment?.type === "tool-suggestExperiment" && experiment.input?.change && experiment.input.measure && <ExperimentCard {...experiment.input as ExperimentIdea} />}
    </article>
  );
}

type ExperimentIdea = Required<Extract<Part, { type: "tool-suggestExperiment"; state: "output-available" }>["input"]>;

/** Opens the normal start page with the form filled in, so the person still decides and sees what it takes to stand out. */
function ExperimentCard({ change, measure, hoped, days }: ExperimentIdea) {
  return (
    <section aria-label="Suggested experiment" className="rounded-3xl bg-primary-soft p-5">
      <p className="flex items-center gap-2 text-sm font-medium"><FlaskConical size={16} aria-hidden="true" /> Find out if it works for you</p>
      <p className="mt-2 break-words text-xl font-semibold leading-snug tracking-tight">{change}</p>
      <p className="mt-1 text-sm leading-6">{days / 7} weeks, judged by whether your {measureName(measure)} goes {hoped}.</p>
      <Link href={`/dashboard/experiments?${new URLSearchParams({ new: "1", change, measure, hoped, days: String(days) })}`} className={`${pill} mt-4 bg-primary text-on-primary hover:bg-primary/90`}>Set it up</Link>
    </section>
  );
}

function Conversations({ items, current, company }: { items: ConversationItem[]; current: string | null; company: string }) {
  const router = useRouter();
  const [removed, setRemoved] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const shown = items.filter(({ id }) => !removed.includes(id));
  async function remove(id: string) {
    const failure = await sendAssistant(`/${id}`, "DELETE");
    if (failure) return setError(failure);
    setRemoved([...removed, id]);
    if (id === current) router.replace(PAGE);
  }
  async function turnOff() {
    const failure = await sendAssistant("", "DELETE");
    if (failure) return setError(failure);
    router.replace(PAGE);
    router.refresh();
  }
  return (
    <aside aria-label="Conversations" className="space-y-4 lg:sticky lg:top-24">
      {current && <Link href={PAGE} className={`${pill} w-full gap-2 border border-line bg-surface/85 hover:bg-primary-soft`}><Plus size={18} aria-hidden="true" /> New conversation</Link>}
      {shown.length > 0 && (
        <div className="panel p-3">
          <h2 className="px-3 pb-1 pt-2 text-sm font-semibold">Conversations</h2>
          <ul className="max-h-[50vh] overflow-y-auto">
            {shown.map(({ id, title, when }) => (
              <li key={id} className={`flex items-center rounded-2xl ${id === current ? "bg-primary-soft" : ""}`}>
                <Link href={`${PAGE}?c=${id}`} aria-current={id === current ? "page" : undefined} className="min-w-0 flex-1 px-3 py-2">
                  <span className="block truncate text-sm font-medium">{title}</span>
                  <span className="block text-xs text-muted">{when}</span>
                </Link>
                {deleting === id
                  ? <button type="button" autoFocus onBlur={() => setDeleting(null)} onClick={() => remove(id)} aria-label={`Delete for good: ${title}`} className="mr-2 min-h-11 shrink-0 rounded-full px-3 text-sm font-semibold text-danger">Delete?</button>
                  : <button type="button" onClick={() => setDeleting(id)} aria-label={`Delete conversation: ${title}`} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-danger"><Trash2 size={16} aria-hidden="true" /></button>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="px-3 text-sm leading-6 text-muted">
        {asking ? (
          <>
            <p>This deletes every conversation and stops sending data to {company}.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={turnOff} className={`${pill} bg-danger text-surface`}>Turn off</button>
              <button type="button" onClick={() => setAsking(false)} className={`${pill} border border-line text-ink hover:bg-primary-soft`}>Cancel</button>
            </div>
          </>
        ) : <button type="button" onClick={() => setAsking(true)} className="min-h-11 font-medium hover:text-ink hover:underline">Turn off the assistant</button>}
        {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
      </div>
    </aside>
  );
}
