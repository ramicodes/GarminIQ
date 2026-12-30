"use client";

import { Share2 } from "lucide-react";
import { useMemo, useState } from "react";
import { StorySheet } from "@/components/dashboard/training/story-sheet";
import { formatDateKey } from "@/lib/dates";
import { formatKm, kmPerWeek, MARATHON_KM, monthName, openingYear, runningYears, yearChange, yearInsight } from "@/lib/running-years";
import type { Session } from "@/lib/training";
import { hours } from "@/lib/weekly-text";

/** Running distance by calendar year. Choosing a year changes the sentence, the numbers and the picture to share. */
export function RunningYears({ sessions, today, firstDay, onOpen }: { sessions: Session[]; today: string; firstDay: string; onOpen: (session: Session) => void }) {
  const years = useMemo(() => runningYears(sessions, today, firstDay), [firstDay, sessions, today]);
  const [year, setYear] = useState(() => openingYear(years, today));
  const [sharing, setSharing] = useState(false);
  const chosen = years.find((item) => item.year === year);
  const max = Math.max(...years.map(({ km }) => km));
  if (!chosen || !max) return null;

  const current = today.startsWith(String(year));
  const insight = yearInsight(years, year, "you");
  const change = yearChange(years, year, today);
  const bestMonth = chosen.months.indexOf(Math.max(...chosen.months));
  const facts: Array<[label: string, value: string, note?: string]> = [
    ["Runs", chosen.runs.toLocaleString("en")],
    ["Time running", hours(chosen.minutes)],
    ["Average week", `${kmPerWeek(chosen, today).toFixed(1)} km`],
    ["Biggest month", chosen.km ? monthName(bestMonth) : "None", chosen.km ? formatKm(Math.floor(chosen.months[bestMonth])) : undefined],
    ["In marathons", (chosen.km / MARATHON_KM).toFixed(1), `of ${MARATHON_KM} km`],
  ];
  return (
    <section className="panel p-5 sm:p-8" aria-labelledby="running-years">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl" aria-live="polite">
          <h2 id="running-years" className="text-3xl font-semibold tracking-tight sm:text-4xl">{formatKm(chosen.km)} run in {year}{current && " so far"}</h2>
          {insight && <p className="mt-2 text-lg font-medium">{insight}</p>}
          <p className="mt-1 text-sm leading-6 text-muted">
            {change}{chosen.recordsFrom && ` Records begin on ${formatDateKey(chosen.recordsFrom, { month: "long", day: "numeric", year: "numeric" })}, so this year is incomplete.`}
          </p>
        </div>
        {chosen.km > 0 && (
          <button type="button" onClick={() => setSharing(true)} className="flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-canvas"><Share2 size={16} aria-hidden="true" /> Create a story</button>
        )}
      </div>

      <div role="group" aria-label="Year" className="mt-7 flex h-56 gap-1 sm:h-64 sm:gap-2">
        {years.map((item) => (
          <button
            key={item.year}
            type="button"
            aria-pressed={item.year === year}
            aria-label={`${item.year}: ${formatKm(item.km)}`}
            onClick={() => setYear(item.year)}
            className="group flex h-full min-w-0 flex-1 flex-col items-center"
          >
            <span className="flex w-full flex-1 flex-col items-center justify-end">
              <span className={`mb-1.5 text-[10px] tabular-nums sm:text-sm ${item.year === year ? "font-semibold text-ink" : "text-muted"}`}>{item.km.toLocaleString("en")}</span>
              {/* The number above needs its own room, so the tallest bar stops short of the top. */}
              <span className={`bar-in w-full max-w-20 rounded-t-lg bg-move transition-opacity ${item.year === year ? "" : "opacity-35 group-hover:opacity-60"}`} style={{ height: `${(item.km / max) * 88}%`, minHeight: 3 }} />
            </span>
            <span className={`mt-2 text-xs tabular-nums sm:text-sm ${item.year === year ? "font-semibold text-ink" : "text-muted"}`}>
              <span className="sm:hidden">’{String(item.year).slice(2)}</span><span className="hidden sm:inline">{item.year}</span>
            </span>
          </button>
        ))}
      </div>

      <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
        {facts.map(([label, value, note]) => (
          <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight">{value}{note && <span className="block text-xs font-normal tracking-normal text-muted">{note}</span>}</dd></div>
        ))}
        {chosen.longest && (
          <div>
            <dt className="text-xs text-muted">Longest run</dt>
            <dd className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight">
              <button type="button" onClick={() => onOpen(chosen.longest!)} className="text-left hover:text-primary">{chosen.longest.km!.toFixed(1)} km<span className="block text-xs font-normal tracking-normal text-muted underline">{formatDateKey(chosen.longest.day, { month: "short", day: "numeric" })}</span></button>
            </dd>
          </div>
        )}
      </dl>
      {sharing && <StorySheet years={years} year={year} today={today} onClose={() => setSharing(false)} />}
    </section>
  );
}
