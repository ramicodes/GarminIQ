"use client";

import { useEffect, useMemo, useState } from "react";
import { SPORT_STYLE } from "@/components/dashboard/training/sport";
import { formatDateKey } from "@/lib/dates";
import { monthlyBars, SPORT_LABEL, SPORTS, weeklyBars, type Session, type TrainingBar } from "@/lib/training";
import { hours } from "@/lib/weekly-text";

const VIEWS = [{ key: "13", label: "3 months" }, { key: "26", label: "6 months" }, { key: "53", label: "1 year" }, { key: "all", label: "All" }] as const;

export function TrainingBars({ sessions, today, firstDay, selected, onSelect }: {
  sessions: Session[]; today: string; firstDay: string; selected: TrainingBar | null; onSelect: (bar: TrainingBar | null) => void;
}) {
  const [view, setView] = useState<(typeof VIEWS)[number]["key"]>("26");
  const [active, setActive] = useState<number | null>(null);
  // Half a year of bars is too narrow for a finger.
  useEffect(() => { if (matchMedia("(max-width: 640px)").matches) setView("13"); }, []);
  const bars = useMemo(() => (view === "all" ? monthlyBars(sessions, today, firstDay) : weeklyBars(sessions, today, Number(view), firstDay)), [firstDay, sessions, today, view]);
  const max = Math.max(60, ...bars.map(({ total, average }) => Math.max(total, average ?? 0)));
  const shown = (active === null ? undefined : bars[active]) ?? bars.find(({ start }) => start === selected?.start) ?? bars[bars.length - 1];
  const average = bars.map((bar, index) => (bar.average === null ? null : `${(((index + 0.5) / bars.length) * 100).toFixed(2)},${(100 - (bar.average / max) * 100).toFixed(2)}`)).filter((point) => point !== null);
  const isYear = (index: number) => index > 0 && bars[index].start.slice(0, 4) !== bars[index - 1].start.slice(0, 4);
  const isMonth = (index: number) => index > 0 && bars[index].start.slice(5, 7) !== bars[index - 1].start.slice(5, 7) && (view === "13" || view === "26" || Number(bars[index].start.slice(5, 7)) % 3 === 1);
  const current = shown.end >= today;
  return (
    <section className="panel p-5 sm:p-8" aria-labelledby="volume">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="volume" className="text-sm font-medium text-muted">
            {view === "all" ? formatDateKey(shown.start, { month: "long", year: "numeric" }) : `Week of ${formatDateKey(shown.start, { month: "long", day: "numeric", year: "numeric" })}`}{current && " so far"}
          </h2>
          <div className="mt-1 text-5xl font-semibold tabular-nums tracking-[-0.04em]">{hours(shown.total)}</div>
          <div className="mt-2 flex min-h-5 flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {SPORTS.filter((sport) => shown.minutes[sport] > 0).map((sport) => (
              <span key={sport} className="flex items-center gap-1.5"><span className={`size-2.5 rounded-full ${SPORT_STYLE[sport].bar}`} />{SPORT_LABEL[sport]} {hours(shown.minutes[sport])}</span>
            ))}
          </div>
        </div>
        <div role="group" aria-label="Time range" className="flex rounded-full bg-canvas/70 p-1">
          {VIEWS.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => { setView(key); setActive(null); onSelect(null); }} className={`rounded-full px-3 py-2 text-sm sm:px-4 font-medium transition-colors ${view === key ? "bg-ink text-canvas" : "text-muted hover:text-ink"}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="relative mt-8 h-56 sm:h-72" onPointerLeave={() => setActive(null)}>
        <div key={view} className="absolute inset-0 flex">
          {bars.map((bar, index) => (
            <button
              key={bar.start}
              type="button"
              aria-pressed={selected?.start === bar.start}
              aria-label={`${view === "all" ? formatDateKey(bar.start, { month: "long", year: "numeric" }) : `Week of ${formatDateKey(bar.start, { month: "long", day: "numeric" })}`}: ${hours(bar.total)}. Show these sessions`}
              onPointerEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              onClick={() => onSelect(selected?.start === bar.start ? null : bar)}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
            >
              <span className={`bar-in flex w-[82%] shrink-0 flex-col-reverse gap-0.5 overflow-hidden rounded-t-md transition-opacity ${shown === bar || (active === null && !selected) ? "" : "opacity-40"}`} style={{ height: `${(bar.total / max) * 100}%`, animationDelay: `${Math.min(index * 12, 500)}ms` }}>
                {SPORTS.map((sport) => bar.minutes[sport] > 0 && <span key={sport} className={`w-full ${SPORT_STYLE[sport].bar}`} style={{ flexGrow: bar.minutes[sport], flexBasis: 0 }} />)}
              </span>
            </button>
          ))}
        </div>
        {average.length > 1 && (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <polyline points={average.join(" ")} fill="none" stroke="rgb(var(--ink))" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
      </div>
      <div className="relative mt-2 h-5 text-xs text-muted" aria-hidden="true">
        {bars.map((bar, index) => (view === "all" ? isYear(index) : isMonth(index)) && (
          <span key={bar.start} className="absolute" style={{ left: `${(index / bars.length) * 100}%` }}>{formatDateKey(bar.start, view === "all" ? { year: "2-digit" } : { month: "short" })}</span>
        ))}
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted">
        {average.length > 1 && <span className="flex items-center gap-2"><span className="h-0.5 w-5 rounded-full bg-ink" /> Average of the 8 weeks before</span>}
        Select a bar to see only its sessions below.
      </p>
    </section>
  );
}
