"use client";

import { useState } from "react";
import { addDays, formatDateKey } from "@/lib/dates";
import type { CheckIn } from "@/lib/experiment-data";
import { BEFORE_DAYS, formatAverage, type Answer, type Measure } from "@/lib/experiments";
import { dayState } from "@/components/dashboard/experiments/kept-days";

const longDay = (day: string) => formatDateKey(day, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

/** Round steps for the scale: whole or half hours for sleep, otherwise 1, 2 or 5 times a power of ten. */
function ticksFor(low: number, high: number, measure: Measure): number[] {
  const rough = (high - low) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = measure === "sleepDurationMin" ? [30, 60, 120, 180].find((item) => item >= rough) ?? 240 : [1, 2, 5, 10].map((item) => item * power).find((item) => item >= rough)!;
  const ticks: number[] = [];
  for (let value = Math.ceil(low / step) * step; value <= high; value += step) ticks.push(value);
  return ticks;
}

export function AnswerChart({ answer, measure, change, color, checkIns }: { answer: Answer; measure: Measure; change: string; color: string; checkIns: CheckIn[] }) {
  const { values, firstDay } = answer;
  const [selected, setSelected] = useState<number | null>(null);
  const known = values.filter((value) => value !== null);
  if (!known.length) return null;
  const spread = Math.max(...known) - Math.min(...known) || 1;
  const [low, high] = [Math.min(...known) - spread * 0.08, Math.max(...known) + spread * 0.08];
  const x = (index: number) => ((index + 0.5) / values.length) * 100;
  const y = (value: number) => (1 - (value - low) / (high - low)) * 100;
  const day = (index: number) => addDays(firstDay, index);
  const text = (index: number) => {
    const value = values[index];
    const note = checkIns.find((item) => item.date === addDays(day(index), measure === "stressAvg" ? 0 : -1));
    return `${longDay(day(index))}: ${value === null ? "no reading" : `${formatAverage(value, measure)}`}${note ? `, ${dayState(note)}${note.notes.length ? ` (${note.notes.join(", ").toLowerCase()})` : ""}` : ""}`;
  };
  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setSelected(Math.max(0, Math.min(values.length - 1, Math.floor(((event.clientX - box.left) / box.width) * values.length))));
  };
  const line = (value: number, from: number, to: number, tone: string) =>
    <span className={`absolute h-1 -translate-y-1/2 rounded-full ${tone}`} style={{ top: `${y(value)}%`, left: `${x(from)}%`, width: `${x(to) - x(from)}%` }} />;
  const change0 = (BEFORE_DAYS / values.length) * 100;

  return (
    <div>
      <div className="flex">
        <div aria-hidden="true" className="relative mr-3 mt-8 h-[220px] w-9 shrink-0 text-xs tabular-nums text-muted sm:h-[280px]">
          {ticksFor(low, high, measure).map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(tick)}%` }}>
              {measure === "sleepDurationMin" ? `${Number((tick / 60).toFixed(1))}h` : Number(tick.toFixed(2))}
            </span>
          ))}
        </div>
        <div
          role="slider" tabIndex={0} aria-label="Read a day" aria-valuemin={0} aria-valuemax={values.length - 1} aria-valuenow={selected ?? values.length - 1} aria-valuetext={text(selected ?? values.length - 1)}
          onPointerDown={pick} onPointerMove={(event) => { if (event.pointerType === "mouse" || event.buttons) pick(event); }}
          onKeyDown={(event) => {
            const now = selected ?? values.length - 1;
            const next = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: values.length - 1 }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            setSelected(Math.max(0, Math.min(values.length - 1, next)));
          }}
          className={`relative min-w-0 flex-1 cursor-crosshair touch-pan-y pt-8 ${color}`}
        >
          <span className="absolute inset-y-0 right-0 overflow-hidden rounded-2xl bg-current opacity-[0.12]" style={{ left: `${change0}%` }} />
          <span className="absolute right-2 top-2 truncate text-xs font-medium text-ink" style={{ left: `calc(${change0}% + 10px)` }}>{change}</span>
          <div className="relative h-[220px] sm:h-[280px]">
            {ticksFor(low, high, measure).map((tick) => <span key={tick} className="absolute inset-x-0 border-t border-line/70" style={{ top: `${y(tick)}%` }} />)}
            {selected !== null && <span className="absolute inset-y-0 w-px bg-ink/60" style={{ left: `${x(selected)}%` }} />}
            {values.map((value, index) => value !== null && (
              <span
                key={index} className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-current ${index === selected ? "size-3.5 ring-2 ring-ink" : "size-1.5 sm:size-2.5"} ${index < BEFORE_DAYS && index !== selected ? "opacity-50" : ""}`}
                style={{ left: `${x(index)}%`, top: `${y(value)}%` }}
              />
            ))}
            {answer.before !== null && line(answer.before, 0, BEFORE_DAYS - 1, "bg-muted")}
            {answer.during !== null && line(answer.during, BEFORE_DAYS, values.length - 1, "bg-ink")}
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="ml-12 mt-2 flex text-xs text-muted">
        <span style={{ width: `${change0}%` }}>{formatDateKey(firstDay)}</span>
        <span className="flex-1">{formatDateKey(day(BEFORE_DAYS))}</span>
        <span>{formatDateKey(day(values.length - 1))}</span>
      </div>
      <p className="mt-3 min-h-6 text-sm text-muted">{selected === null ? "Each dot is a day, the lines are averages. Tap a day to read it." : text(selected)}</p>
    </div>
  );
}

const BINS = 15;
/** Every past shift as a stack of dots, with this one marked. */
export function PastShifts({ past, shift, label, color, description }: { past: number[]; shift: number | null; label: string; color: string; description: string }) {
  const reach = Math.max(...past.map(Math.abs), Math.abs(shift ?? 0)) * 1.08 || 1;
  const stacks = new Array<number>(BINS * 2 + 1).fill(0);
  for (const value of past) stacks[Math.round((value / reach) * BINS) + BINS] += 1;
  const tallest = Math.max(...stacks);
  const place = (value: number) => 50 + (value / reach) * (BINS / (BINS * 2 + 1)) * 100;
  return (
    <div role="img" aria-label={description} className="mt-6">
      <div className="relative h-36">
        <div className="absolute inset-x-0 bottom-0 flex h-24 items-end border-b border-line">
          {stacks.map((count, index) => (
            <span key={index} className="flex min-w-0 flex-1 flex-col-reverse items-center gap-px pb-px">
              {Array.from({ length: count }, (_, dot) => <span key={dot} className="w-[min(7px,85%)] rounded-full bg-muted/80" style={{ height: Math.min(7, 92 / tallest - 1) }} />)}
            </span>
          ))}
        </div>
        {shift !== null && (
          <span className={`absolute bottom-0 top-7 w-[3px] -translate-x-1/2 rounded-full bg-current ${color}`} style={{ left: `${place(shift)}%` }}>
            <span className="absolute -top-1 left-1/2 size-3.5 -translate-x-1/2 rounded-full bg-current" />
            <span className={`absolute -top-7 whitespace-nowrap text-sm font-semibold text-ink ${shift > 0 ? "right-0" : "left-0"}`}>{label}</span>
          </span>
        )}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted"><span>Lower</span><span>No shift</span><span>Higher</span></div>
    </div>
  );
}
