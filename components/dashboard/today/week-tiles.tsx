"use client";

import { useState } from "react";
import type { Mood } from "@/components/visual/backdrop";
import { SIGNAL_TEXT } from "@/components/visual/range-bar";
import { formatReading, SIGNALS } from "@/lib/baseline";
import { formatDateKey } from "@/lib/dates";

export interface WeekDay {
  date: string;
  steps: number | null;
  sleepDurationMin: number | null;
  hrvMs: number | null;
  restingHeartRateBpm: number | null;
  trainingMinutes: number | null;
}

const minutes = (value: number) => (value < 60 ? `${Math.round(value)} min` : formatReading(value, "sleepDurationMin"));

export function WeekTiles({ week, averages, heart }: {
  week: WeekDay[];
  /** The heart reading to show; HRV is missing for people who use Google Health. */
  heart: "hrvMs" | "restingHeartRateBpm";
  averages: { steps: number | null; sleepDurationMin: number | null; hrvMs: number | null; restingHeartRateBpm: number | null; trainingMinutes: number | null };
}) {
  const steps = (value: number) => Math.round(value).toLocaleString("en");
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <Tile title="Steps" unit="a day" color="move" values={week.map((day) => [day.date, day.steps])} headline={averages.steps} format={steps} unfinished />
      <Tile title="Sleep" unit="a night" color="sleep" values={week.map((day) => [day.date, day.sleepDurationMin])} headline={averages.sleepDurationMin} format={(value) => formatReading(value, "sleepDurationMin")} />
      <Tile title={SIGNALS[heart].label} unit="on average" color="heart" values={week.map((day) => [day.date, day[heart]])} headline={averages[heart]} format={(value) => formatReading(value, heart)} dots />
      <Tile title="Training" unit="in total" color="move" values={week.map((day) => [day.date, day.trainingMinutes])} headline={averages.trainingMinutes} format={minutes} />
    </div>
  );
}

function Tile({ title, unit, color, values, headline, format, dots = false, unfinished = false }: {
  title: string;
  unit: string;
  color: Mood;
  values: Array<[string, number | null]>;
  headline: number | null;
  format: (value: number) => string;
  /** Heart readings have no meaningful zero, so they are drawn as dots rather than bars. */
  dots?: boolean;
  /** Today's total is still growing. */
  unfinished?: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  const known = values.flatMap(([, value]) => value ?? []);
  const max = Math.max(...known, 1);
  const min = dots ? Math.min(...known, max) : 0;
  const height = (value: number) => (dots ? 14 + ((value - min) / (max - min || 1)) * 72 : Math.max(3, (value / max) * 100));
  const chosen = active === null ? null : values[active];
  return (
    <div className="lift panel min-w-0 p-4 sm:p-5">
      <div className="text-sm font-medium text-muted">{title}</div>
      <div className="mt-1 truncate text-xl font-semibold tabular-nums tracking-tight sm:text-3xl">
        {chosen ? (chosen[1] === null ? "—" : format(chosen[1])) : headline === null ? "—" : format(headline)}
      </div>
      <div className="truncate text-xs text-muted">
        {chosen ? `${formatDateKey(chosen[0], { weekday: "long" })}${unfinished && active === values.length - 1 ? " so far" : ""}` : unit}
      </div>
      <div className={`mt-4 flex h-24 max-sm:-mx-3.5 sm:gap-2 ${SIGNAL_TEXT[color]}`} onPointerLeave={() => setActive(null)}>
        {values.map(([date, value], index) => (
          <button
            key={date}
            type="button"
            aria-label={`${title}, ${formatDateKey(date, { weekday: "long" })}: ${value === null ? "no reading" : format(value)}`}
            onPointerEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(index)}
            className="flex min-w-0 flex-1 cursor-default flex-col rounded-md max-sm:px-0.5"
          >
            <span className="relative block w-full flex-1">
              {value === null ? <span className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-line" /> : dots ? (
                <span className="pop absolute left-1/2 size-3 -translate-x-1/2 rounded-full bg-current" style={{ bottom: `${height(value)}%`, animationDelay: `${index * 50}ms`, opacity: active === null || active === index ? 1 : 0.45 }} />
              ) : (
                <span
                  className="bar-in absolute inset-x-0 bottom-0 rounded-t-md rounded-b-sm bg-current transition-opacity"
                  style={{ height: `${height(value)}%`, animationDelay: `${index * 50}ms`, opacity: active === null ? (unfinished && index === values.length - 1 ? 0.45 : 0.9) : active === index ? 1 : 0.4 }}
                />
              )}
            </span>
            <span className="mt-1.5 block text-center text-[11px] text-muted" aria-hidden="true">{formatDateKey(date, { weekday: "narrow" })}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
