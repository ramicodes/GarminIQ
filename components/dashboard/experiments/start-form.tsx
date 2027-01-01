"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { useIsDemo } from "@/components/dashboard/app-link";
import { chip, pill, sendExperiment } from "@/components/dashboard/experiments/request";
import { TREND_MOODS } from "@/components/dashboard/day-readings";
import { useMood } from "@/components/visual/backdrop";
import { addDays, formatDateKey } from "@/lib/dates";
import { answerDay, formatShift, LENGTHS, MAX_CHANGE_LENGTH, MAX_LOOK_BACK_DAYS, measureName, MEASURES, type Hoped, type Measure } from "@/lib/experiments";
import { GUIDE_SIGNALS } from "@/lib/guide";

const IDEAS = ["No caffeine after 2 PM", "In bed by 10:30 PM", "Easy runs truly easy", "No screens in bed"];
const DIRECTIONS: Record<Measure, Record<Hoped, string>> = {
  sleepDurationMin: { up: "Longer", down: "Shorter" },
  sleepScore: { up: "Higher", down: "Lower" },
  hrvMs: { up: "Higher", down: "Lower" },
  restingHeartRateBpm: { up: "Higher", down: "Lower" },
  stressAvg: { up: "Higher", down: "Lower" },
};
/** Far enough back for the longest experiment to have an answer. */
const DEMO_LOOK_BACK_DAYS = 60;
const usually = (measure: Measure): Hoped => (GUIDE_SIGNALS[measure].direction === 1 ? "up" : "down");

export interface Draft { change: string; measure: Measure; hoped: Hoped; days: number }

export function StartForm({ today, needed, draft, running }: {
  today: string;
  /** Change needed to stand out, by reading and length, for a start today. */
  needed: Record<Measure, Record<number, number | null>>;
  draft: Partial<Draft>;
  running: boolean;
}) {
  const router = useRouter();
  const demo = useIsDemo();
  const [change, setChange] = useState(draft.change ?? "");
  const [measure, setMeasure] = useState<Measure>(draft.measure ?? "sleepDurationMin");
  const [hoped, setHoped] = useState<Hoped>(draft.hoped ?? usually(draft.measure ?? "sleepDurationMin"));
  const [days, setDays] = useState(draft.days ?? 28);
  const [startDate, setStartDate] = useState(demo ? addDays(today, -DEMO_LOOK_BACK_DAYS) : today);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useMood(TREND_MOODS[measure]);
  const need = needed[measure][days];
  const past = Boolean(startDate) && startDate <= today && today >= answerDay({ measure, startDate, days });

  async function start(event: FormEvent) {
    event.preventDefault();
    if (demo) {
      // Nothing is stored in the demo, so the answer page works from the address.
      router.push(`/demo/experiments/try?${new URLSearchParams({ change, measure, hoped, days: String(days), startDate })}`);
      return;
    }
    setPending(true);
    setError("");
    const result = await sendExperiment("", "POST", { change, measure, hoped, days, startDate });
    if (result.id) {
      router.push(`/dashboard/experiments/${result.id}`);
      router.refresh();
      return;
    }
    setError(result.error ?? "That could not be saved. Try again.");
    setPending(false);
  }

  return (
    <form method="post" onSubmit={start} className="grid items-start gap-5 sm:gap-6 lg:grid-cols-[1.25fr_1fr]">
      <div className="panel space-y-7 p-5 sm:p-8">
        <div>
          <label htmlFor="change" className="text-lg font-semibold tracking-tight">I&apos;m changing</label>
          <input
            id="change" name="change" required maxLength={MAX_CHANGE_LENGTH} autoComplete="off" value={change} onChange={(event) => setChange(event.target.value)}
            placeholder="One thing you can keep up"
            className="mt-3 h-14 w-full rounded-2xl border border-muted bg-canvas px-4 text-lg font-medium outline-none placeholder:font-normal placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {IDEAS.map((idea) => <button key={idea} type="button" aria-pressed={change === idea} onClick={() => setChange(idea)} className={chip(change === idea)}>{idea}</button>)}
          </div>
        </div>
        <fieldset>
          <legend className="text-lg font-semibold tracking-tight">I expect this to move</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {MEASURES.map((key) => (
              <button key={key} type="button" aria-pressed={measure === key} onClick={() => { setMeasure(key); setHoped(usually(key)); }} className={chip(measure === key)}>{GUIDE_SIGNALS[key].label}</button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-lg font-semibold tracking-tight">I hope it gets</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["up", "down"] as const).map((key) => <button key={key} type="button" aria-pressed={hoped === key} onClick={() => setHoped(key)} className={chip(hoped === key)}>{DIRECTIONS[measure][key]}</button>)}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-lg font-semibold tracking-tight">For</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {LENGTHS.map((length) => <button key={length} type="button" aria-pressed={days === length} onClick={() => setDays(length)} className={chip(days === length)}>{length / 7} weeks</button>)}
          </div>
        </fieldset>
        <div>
          <label htmlFor="start" className="text-lg font-semibold tracking-tight">Starting</label>
          <input
            id="start" name="start" type="date" required value={startDate} min={addDays(today, -MAX_LOOK_BACK_DAYS)} max={today} onChange={(event) => setStartDate(event.target.value)}
            className="mt-3 block h-12 rounded-2xl border border-muted bg-canvas px-4 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
          <p className="mt-2 text-sm leading-6 text-muted">Already changed something? Enter the day it began, and your history can answer right away.</p>
        </div>
      </div>

      <div className="panel p-5 sm:p-8 lg:sticky lg:top-24">
        <h2 className="text-2xl font-semibold tracking-tight">Before you commit</h2>
        <p className="mt-2 leading-7 text-muted">Your readings go up and down without any change. This is how big a shift has to be to stand out.</p>
        <div aria-live="polite" className="mt-5 rounded-3xl bg-primary-soft p-5">
          {need === null ? (
            <>
              <p className="text-xl font-semibold leading-snug tracking-tight">There isn&apos;t enough {measureName(measure)} yet.</p>
              <p className="mt-2 text-sm leading-6">An answer needs at least 14 readings in the four weeks before, and 21 in the 60 days before.</p>
            </>
          ) : (
            <>
              <p className="text-xl font-semibold leading-snug tracking-tight">It has to move by about {formatShift(need, measure)} or more.</p>
              <p className="mt-2 text-sm leading-6">Anything smaller looks the same as your usual swings in {measureName(measure)}. If you expect less than that, this experiment can&apos;t tell you.</p>
            </>
          )}
        </div>
        <p className="mt-5 text-sm leading-6 text-muted">
          {past
            ? "This period is already over, so you'll see the answer now. Picking a change after seeing how things went makes a chance result more likely, so hold it more loosely."
            : `The four weeks before you start become the "before". ${startDate && startDate <= today ? `The answer opens on ${formatDateKey(answerDay({ measure, startDate, days }), { month: "long", day: "numeric" })}.` : ""}`}
        </p>
        {running && !past && <p className="mt-4 rounded-2xl bg-warning-soft px-4 py-3 text-sm leading-6 text-warning">You have an experiment running. Until it ends, you can only look back at a finished period.</p>}
        <button type="submit" disabled={pending || (running && !past)} className={`${pill} mt-5 w-full bg-primary text-on-primary hover:bg-primary/90 sm:w-auto`}>
          {pending ? "Saving…" : past ? "Show me the answer" : "Start the experiment"}
        </button>
        {error && <p role="alert" className="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm leading-6 text-danger">{error}</p>}
        <p className="mt-5 text-sm leading-6 text-muted">For everyday habits. Talk to your doctor before changing medicine or treatment.</p>
      </div>
    </form>
  );
}
