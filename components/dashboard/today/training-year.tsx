"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { dateFromKey, formatDateKey } from "@/lib/dates";

const CELL = 20;
const TOP = 22;

/** A year of training: one dot a day, larger for longer sessions. */
export function TrainingYear({ days }: { days: Array<{ date: string; minutes: number | null }> }) {
  const [active, setActive] = useState<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // On a phone the year is wider than the screen, so it opens at the present.
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; }, []);
  const { offset, longest, total, trained, streak, months } = useMemo(() => {
    const first = (dateFromKey(days[0].date).getUTCDay() + 6) % 7;
    const minutes = days.map((day) => day.minutes ?? 0);
    let weeks = 0;
    // Counts back from the current week, which may not have a session yet.
    for (let end = days.length, isCurrent = true; end > 0; isCurrent = false) {
      const start = Math.max(0, end - (((first + end - 1) % 7) + 1));
      const active = minutes.slice(start, end).some((value) => value > 0);
      if (!active && !isCurrent) break;
      if (active) weeks += 1;
      end = start;
    }
    return {
      offset: first,
      longest: Math.max(1, ...minutes),
      total: minutes.reduce((sum, value) => sum + value, 0),
      trained: minutes.filter((value) => value > 0).length,
      streak: weeks,
      months: days.flatMap((day, index) => (day.date.endsWith("-01") ? [{ index, label: formatDateKey(day.date, { month: "short" }) }] : [])),
    };
  }, [days]);
  const place = (index: number) => ({ x: Math.floor((index + offset) / 7) * CELL + CELL / 2, y: TOP + ((index + offset) % 7) * CELL + CELL / 2 });
  const width = (Math.floor((days.length - 1 + offset) / 7) + 1) * CELL;
  const chosen = active === null ? null : days[active];

  function find(event: React.PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const column = Math.floor(((event.clientX - box.left) / box.width) * (width / CELL));
    const row = Math.floor((((event.clientY - box.top) / box.height) * (TOP + 7 * CELL) - TOP) / CELL);
    const index = column * 7 + row - offset;
    setActive(row >= 0 && row < 7 && index >= 0 && index < days.length ? index : null);
  }

  return (
    <section className="panel p-5 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your year in motion</h2>
          <p className="mt-1 text-sm text-muted" aria-live="polite">
            {chosen
              ? `${formatDateKey(chosen.date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}: ${chosen.minutes === null ? "nothing recorded" : chosen.minutes ? `${chosen.minutes} minutes of training` : "no workout"}`
              : "One dot a day. The larger the dot, the longer you trained."}
          </p>
        </div>
        <dl className="flex gap-7">
          {[[Math.round(total / 60).toLocaleString("en"), "hours"], [String(trained), "active days"], [String(streak), streak === 1 ? "week in a row" : "weeks in a row"]].map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse"><dt className="text-xs text-muted">{label}</dt><dd className="text-2xl font-semibold tabular-nums tracking-tight">{value}</dd></div>
          ))}
        </dl>
      </div>
      <div ref={scroller} className="mt-6 overflow-x-auto pb-1" tabIndex={0} role="group" aria-label="Training by day over the past year">
        <svg
          viewBox={`0 0 ${width} ${TOP + 7 * CELL}`}
          className="block w-full min-w-[860px] text-move"
          role="img"
          aria-label={`${trained} active days and ${Math.round(total / 60)} hours of training over the past year`}
          onPointerMove={find}
          onPointerDown={find}
          onPointerLeave={() => setActive(null)}
        >
          {months.map(({ index, label }) => <text key={index} x={place(index).x - CELL / 2} y={12} fontSize="12" className="fill-muted">{label}</text>)}
          {days.map((day, index) => {
            const { x, y } = place(index);
            const size = day.minutes ? 3.5 + Math.sqrt(day.minutes / longest) * 5.5 : 1.6;
            return <circle key={day.date} cx={x} cy={y} r={size} className={day.minutes ? "fill-current" : "fill-muted"} opacity={active === index ? 1 : day.minutes ? 0.82 : 0.4} stroke={active === index ? "rgb(var(--ink))" : "none"} strokeWidth="2" />;
          })}
        </svg>
      </div>
    </section>
  );
}
