"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useIsDemo } from "@/components/dashboard/app-link";
import { DeleteExperiment } from "@/components/dashboard/experiments/delete-experiment";
import { dayLabel, KeptDays } from "@/components/dashboard/experiments/kept-days";
import { chip, pill, sendExperiment } from "@/components/dashboard/experiments/request";
import { TREND_MOODS } from "@/components/dashboard/day-readings";
import { useMood } from "@/components/visual/backdrop";
import { SIGNAL_TEXT } from "@/components/visual/range-bar";
import { dateFromKey, formatDateKey, lastDays } from "@/lib/dates";
import type { CheckIn, StoredExperiment } from "@/lib/experiment-data";
import { answerDay, lastDay, measureName, NOTES } from "@/lib/experiments";

const long = (day: string) => formatDateKey(day, { month: "long", day: "numeric" });

export function RunningView({ experiment, today }: { experiment: StoredExperiment; today: string }) {
  const router = useRouter();
  const demo = useIsDemo();
  const end = lastDay(experiment);
  const days = lastDays(end, experiment.days);
  const latest = today < end ? today : end;
  const [checkIns, setCheckIns] = useState<CheckIn[]>(experiment.checkIns);
  const [selected, setSelected] = useState(latest);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const color = SIGNAL_TEXT[TREND_MOODS[experiment.measure]];
  useMood(TREND_MOODS[experiment.measure]);
  const current = checkIns.find((item) => item.date === selected);
  const number = Math.round((dateFromKey(latest).getTime() - dateFromKey(experiment.startDate).getTime()) / 86_400_000) + 1;

  async function save(next: CheckIn) {
    const before = checkIns;
    setCheckIns([...checkIns.filter((item) => item.date !== next.date), next]);
    setMessage(demo ? "In the demo, check-ins aren't saved." : "");
    setError("");
    if (demo) return;
    setPending(true);
    const result = await sendExperiment(`/${experiment.id}`, "PUT", next);
    setPending(false);
    if (result.error) {
      setCheckIns(before);
      setError(result.error);
      return;
    }
    setMessage("Saved.");
    router.refresh();
  }
  async function stop() {
    setPending(true);
    const result = await sendExperiment(`/${experiment.id}`, "PATCH", { stop: true });
    setPending(false);
    if (result.error) setError(result.error);
    else router.refresh();
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="pb-2">
        <h1 className="max-w-[20ch] break-words text-4xl font-semibold tracking-[-0.035em] sm:text-6xl">{experiment.change}</h1>
        <p className="mt-4 max-w-[60ch] text-lg leading-7 text-muted">Watching your {measureName(experiment.measure)}. The last day is {long(end)}.</p>
      </header>
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
        <section aria-label="Progress" className="panel p-5 sm:p-8">
          <p className={`font-semibold leading-none tracking-[-0.06em] ${color}`}>
            <span className="text-8xl tabular-nums sm:text-9xl">{number}</span>
            <span className="ml-2 text-xl tracking-tight text-muted">of {experiment.days} days</span>
          </p>
          <div className="mt-6"><KeptDays days={days} checkIns={checkIns} color={color} today={latest} selected={selected} onSelect={(day) => { setSelected(day); setMessage(""); setError(""); }} /></div>
          <p className="mt-4 text-sm leading-6 text-muted">Filled: kept to it. Outlined: missed. Tap a day to change it. Missed days still count, because this tests real life.</p>
        </section>
        <section aria-label="Check in" className="panel p-5 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">{selected === today ? "Did you keep to it today?" : `Did you keep to it on ${dayLabel(selected)}?`}</h2>
          <p className="mt-2 leading-7 text-muted">One tap a day. Your watch does the rest.</p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {[true, false].map((kept) => (
              <button
                key={String(kept)} type="button" disabled={pending} aria-pressed={current?.kept === kept} onClick={() => save({ date: selected, kept, notes: current?.notes ?? [] })}
                className={`${pill} border ${current?.kept === kept ? "border-ink bg-ink text-canvas" : "border-line hover:bg-primary-soft"}`}
              >
                {kept ? "Yes" : "Not this time"}
              </button>
            ))}
          </div>
          {current && (
            <fieldset className="mt-6">
              <legend className="text-lg font-semibold tracking-tight">Anything unusual?</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {NOTES.map((note) => {
                  const on = current.notes.includes(note);
                  return <button key={note} type="button" disabled={pending} aria-pressed={on} onClick={() => save({ ...current, notes: on ? current.notes.filter((item) => item !== note) : [...current.notes, note] })} className={chip(on)}>{note}</button>;
                })}
              </div>
            </fieldset>
          )}
          <p role="status" className="mt-4 min-h-6 text-sm text-muted">{message}</p>
          {error && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm leading-6 text-danger">{error}</p>}
        </section>
      </div>
      <section className="panel p-5 sm:p-8">
        <h2 className="text-2xl font-semibold tracking-tight">The answer stays closed until {long(answerDay(experiment))}</h2>
        <p className="mt-2 max-w-[70ch] leading-7 text-muted">Early results swing a lot, and seeing them can change what you do.</p>
        {!demo && <div className="mt-5 flex flex-wrap items-center gap-2.5">
          {asking ? (
            <>
              <p className="w-full text-sm leading-6">Stopping now means this experiment never gets an answer.</p>
              <button type="button" disabled={pending} onClick={stop} className={`${pill} bg-ink text-canvas`}>Stop without an answer</button>
              <button type="button" onClick={() => setAsking(false)} className={`${pill} border border-line hover:bg-primary-soft`}>Keep going</button>
            </>
          ) : <button type="button" onClick={() => setAsking(true)} className={`${pill} border border-line hover:bg-primary-soft`}>Stop early</button>}
          {!asking && <DeleteExperiment id={experiment.id} />}
        </div>}
      </section>
    </div>
  );
}
