"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendAssistant } from "@/components/dashboard/assistant/request";
import { pill } from "@/components/dashboard/experiments/request";
import { APP_NAME } from "@/lib/site";

const SENT = [
  "The questions you type and the conversation so far",
  "Your readings, sessions, alerts and experiments, as far as a question needs them",
  "Your age, sex, training background and main goal, if you entered them",
];
const KEPT = ["Your name and email", "Where your activities took place", "Your Garmin key"];

/** Nothing is sent to an AI company before the person agrees here. */
export function TurnOn({ company }: { company: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function agree() {
    setPending(true);
    const failure = await sendAssistant("", "PUT");
    if (failure) {
      setError(failure);
      setPending(false);
    } else router.refresh();
  }
  const list = (title: string, items: string[]) => (
    <div>
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 leading-7">{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
  return (
    <section className="panel max-w-4xl p-5 sm:p-8">
      <p className="max-w-[62ch] text-lg leading-8">
        The answers are written by an AI model from {company}. Until now, your readings have never left {APP_NAME} for an AI service, so this needs your yes.
      </p>
      <div className="mt-7 grid gap-7 sm:grid-cols-2">
        {list(`Sent to ${company}`, SENT)}
        {list("Never sent", KEPT)}
      </div>
      <p className="mt-7 max-w-[62ch] leading-7 text-muted">
        {company} says it doesn&apos;t train its models on this data unless the account owner opts in, and that it normally deletes it within 30 days. Conversations are saved in {APP_NAME} until you delete them. You can turn this off here at any time.
      </p>
      <p className="mt-3 max-w-[62ch] leading-7 text-muted">AI can be wrong, and it is not medical advice.</p>
      <button type="button" disabled={pending} onClick={agree} className={`${pill} mt-7 bg-primary text-on-primary hover:bg-primary/90`}>{pending ? "Turning on…" : "Agree and turn on"}</button>
      {error && <p role="alert" className="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm leading-6 text-danger">{error}</p>}
    </section>
  );
}
