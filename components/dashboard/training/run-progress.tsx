"use client";

import { useMemo, useState } from "react";
import { median } from "@/lib/baseline";
import { dateFromKey, formatDateKey } from "@/lib/dates";
import { comparableRuns, compareWithLastYear, formatPace, MIN_COMPARE_RUNS, RUN_DISTANCES, type Session } from "@/lib/training";

type Run = ReturnType<typeof comparableRuns>[number];
const YEARS = 3;
const DAY_MS = 86_400_000;

/** Pace and heart rate of similar runs, on two charts because they have different units. */
export function RunProgress({ sessions, today, onOpen }: { sessions: Session[]; today: string; onOpen: (session: Session) => void }) {
  const groups = useMemo(() => RUN_DISTANCES.map((distance) => ({ ...distance, runs: comparableRuns(sessions, distance.from, distance.to) })), [sessions]);
  const [chosen, setChosen] = useState(() => {
    const recent = groups.map(({ runs }) => runs.filter(({ session }) => daysBetween(session.day, today) < 365).length);
    return recent.indexOf(Math.max(...recent));
  });
  const [active, setActive] = useState<Run | null>(null);
  const { runs, label } = groups[chosen];
  const shown = useMemo(() => runs.filter(({ session }) => daysBetween(session.day, today) < YEARS * 365), [runs, today]);
  const comparison = compareWithLastYear(runs, today);
  if (groups.every((group) => group.runs.length < MIN_COMPARE_RUNS)) return null;
  const seconds = comparison ? Math.round((comparison.now.pace - comparison.before.pace) * 60) : 0;
  const beats = comparison ? Math.round(comparison.now.heartRate - comparison.before.heartRate) : 0;
  return (
    <section className="panel p-5 sm:p-8" aria-labelledby="runs">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h2 id="runs" className="text-2xl font-semibold tracking-tight sm:text-3xl">{comparison ? headline(seconds, beats) : "How similar runs compare"}</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            {comparison
              ? `Runs of ${label} in the past 90 days: ${formatPace(comparison.now.pace)} at ${Math.round(comparison.now.heartRate)} bpm. Same 90 days a year ago: ${formatPace(comparison.before.pace)} at ${Math.round(comparison.before.heartRate)} bpm. Comparing the same season keeps heat from hiding the change.`
              : `A comparison with last year needs ${MIN_COMPARE_RUNS} runs of ${label} in the past 90 days and in the same 90 days a year ago.`}
          </p>
        </div>
        <div role="group" aria-label="Run distance" className="flex flex-wrap gap-1 rounded-3xl bg-canvas/70 p-1">
          {groups.map((group, index) => group.runs.length > 0 && (
            <button key={group.label} type="button" aria-pressed={index === chosen} onClick={() => { setChosen(index); setActive(null); }} className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${index === chosen ? "bg-ink text-canvas" : "text-muted hover:text-ink"}`}>{group.label}</button>
          ))}
        </div>
      </div>
      {shown.length > 0 && (
        <>
          <p className="mt-6 min-h-5 text-sm font-medium" aria-live="polite">
            {active ? `${formatDateKey(active.session.day, { month: "short", day: "numeric", year: "numeric" })}: ${active.session.km!.toFixed(1)} km, ${formatPace(active.pace)} at ${active.heartRate} bpm` : <span className="text-muted">Touch a run to read it. Select it to open it.</span>}
          </p>
          <div className="mt-3 grid gap-6 lg:grid-cols-2">
            <Scatter title="Pace" note="faster is higher" runs={shown} today={today} value={(run) => run.pace} format={(value) => formatPace(value)} inverted color="text-move" active={active} onActive={setActive} onOpen={onOpen} />
            <Scatter title="Average heart rate" runs={shown} today={today} value={(run) => run.heartRate} format={(value) => `${Math.round(value)} bpm`} color="text-heart" active={active} onActive={setActive} onOpen={onOpen} />
          </div>
        </>
      )}
    </section>
  );
}

const daysBetween = (from: string, to: string) => (dateFromKey(to).getTime() - dateFromKey(from).getTime()) / DAY_MS;

function headline(seconds: number, beats: number) {
  const pace = Math.abs(seconds) < 5 ? "Similar runs are at the same pace" : `Similar runs are ${Math.abs(seconds)} seconds per km ${seconds < 0 ? "faster" : "slower"}`;
  const heart = Math.abs(beats) < 2 ? "at the same heart rate" : `with heart rate ${Math.abs(beats)} bpm ${beats < 0 ? "lower" : "higher"}`;
  return `${pace}, ${heart}.`;
}

const WIDTH = 600;
const HEIGHT = 240;

function Scatter({ title, note, runs, today, value, format, inverted = false, color, active, onActive, onOpen }: {
  title: string; note?: string; runs: Run[]; today: string; value: (run: Run) => number; format: (value: number) => string; inverted?: boolean; color: string;
  active: Run | null; onActive: (run: Run | null) => void; onOpen: (session: Session) => void;
}) {
  const span = Math.max(90, ...runs.map(({ session }) => daysBetween(session.day, today)));
  const values = runs.map(value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (day: string) => 10 + (1 - daysBetween(day, today) / span) * (WIDTH - 20);
  const y = (reading: number) => {
    const share = (reading - min) / (max - min || 1);
    return 16 + (inverted ? share : 1 - share) * (HEIGHT - 32);
  };
  const quarters = useMemo(() => {
    const found = new Map<number, Run[]>();
    for (const run of runs) {
      const quarter = Math.floor(daysBetween(run.session.day, today) / 91);
      found.set(quarter, [...(found.get(quarter) ?? []), run]);
    }
    return [...found].filter(([, items]) => items.length >= 3).sort(([a], [b]) => b - a);
  }, [runs, today]);
  function nearest(event: React.PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const [px, py] = [((event.clientX - box.left) / box.width) * WIDTH, ((event.clientY - box.top) / box.height) * HEIGHT];
    return runs.reduce((best, run) => {
      const distance = Math.hypot(x(run.session.day) - px, y(value(run)) - py);
      return distance < best.distance ? { run, distance } : best;
    }, { run: runs[0], distance: Infinity }).run;
  }
  const line = quarters.map(([quarter, items], index) =>
    // A quarter without enough runs breaks the line.
    `${index && quarters[index - 1][0] === quarter + 1 ? "L" : "M"}${(10 + (1 - Math.min(span, quarter * 91 + 45) / span) * (WIDTH - 20)).toFixed(1)},${y(median(items.map(value))).toFixed(1)}`).join("");
  return (
    <figure>
      <figcaption className="flex justify-between text-sm font-medium">{title} <span className="font-normal text-muted">{note}</span></figcaption>
      <div className="mt-2 grid grid-cols-[4rem_1fr] text-xs text-muted">
        <div className="flex flex-col justify-between py-2 tabular-nums"><span>{format(inverted ? min : max)}</span><span>{format(inverted ? max : min)}</span></div>
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`${title} of ${runs.length} runs, from ${format(min)} to ${format(max)}. Every run is also in the session list.`}
          className={`w-full cursor-pointer touch-pan-y rounded-2xl bg-canvas/40 ${color}`}
          onPointerMove={(event) => onActive(nearest(event))}
          onPointerDown={(event) => onActive(nearest(event))}
          onPointerLeave={(event) => { if (event.pointerType === "mouse") onActive(null); }}
          onClick={() => active && onOpen(active.session)}
        >
          {runs.map((run) => (
            <circle key={run.session.id} cx={x(run.session.day)} cy={y(value(run))} r={active === run ? 9 : 4.5} fill="currentColor" opacity={active === run ? 1 : 0.4} stroke={active === run ? "rgb(var(--ink))" : "none"} strokeWidth="2.5" />
          ))}
          {quarters.length > 1 && <path d={line} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
        <span />
        <div className="mt-1.5 flex justify-between"><span>{formatDateKey(runs[runs.length - 1].session.day, { month: "short", year: "numeric" })}</span><span>Line: typical run per 3 months</span><span>Now</span></div>
      </div>
    </figure>
  );
}
