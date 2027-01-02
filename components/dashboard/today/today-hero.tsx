"use client";

import { AppAnchor, AppLink } from "@/components/dashboard/app-link";
import { ArrowRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Aura } from "@/components/visual/aura";
import { useMood, type Mood } from "@/components/visual/backdrop";
import { RangeBar, SIGNAL_TEXT } from "@/components/visual/range-bar";
import { formatReading, SIGNALS, type SignalKey } from "@/lib/baseline";
import { formatDateKey } from "@/lib/dates";
import { guideLink } from "@/lib/guide";
import { SCORE_NAME, TYPICAL_SCORE, type Readiness, type ReadinessPart } from "@/lib/readiness";
import { standing, STANDING_TEXT, type HistoryDay } from "@/lib/today";

export type HaloView = "score" | SignalKey;

export const HALO_MOODS: Record<HaloView, Mood> = {
  score: "ready", hrvMs: "heart", restingHeartRateBpm: "heart", sleepScore: "sleep", sleepDurationMin: "sleep",
};
const ORB: Record<Mood, readonly [string, string, string]> = {
  ready: ["ready", "primary", "sleep"],
  sleep: ["sleep", "primary", "ready"],
  heart: ["heart", "sleep", "move"],
  move: ["move", "heart", "primary"],
};
/** Scores the headline calls "close to your usual". */
const USUAL_SCORES: [number, number] = [60, 85];

function headline(readiness: Readiness) {
  if (readiness.status === "learning") return "Learning your normal.";
  if (readiness.status === "missing") return "Waiting for last night.";
  if (readiness.score >= USUAL_SCORES[1]) return "Better than your usual.";
  if (readiness.score >= USUAL_SCORES[0]) return "Close to your usual.";
  if (readiness.score >= 45) return "Below your usual.";
  return "Well below your usual.";
}

const MISSING_NAMES: Record<SignalKey, string> = {
  hrvMs: "HRV", sleepScore: "a sleep score", restingHeartRateBpm: "resting heart rate", sleepDurationMin: "time asleep",
};

function explanation(readiness: Readiness) {
  if (readiness.status === "learning") {
    return readiness.kind === "recovery"
      ? `Your recovery trend compares you with your own past 60 days. It has ${readiness.readings} of the ${readiness.needed} nights with a resting heart rate and time asleep that it needs.`
      : `Readiness compares you with your own past 60 days. It has ${readiness.readings} of the ${readiness.needed} nights with HRV and a sleep score that it needs.`;
  }
  if (readiness.status === "missing") {
    const names = readiness.missing.map((key) => MISSING_NAMES[key]).join(" or ");
    return `There is no usable reading of ${names} for last night. Sync again once your watch has uploaded it.`;
  }
  const moved = readiness.parts.filter((part) => part.points).sort((a, b) => Math.abs(b.points!) - Math.abs(a.points!)).slice(0, 2);
  if (!moved.length) return `A typical day for you scores ${TYPICAL_SCORE}, and nothing moved today's score.`;
  const names = moved.map((part) => `${SIGNALS[part.key].label.replace(/^(?!HRV)./, (letter) => letter.toLowerCase())} (${signed(part.points!)})`);
  return `A typical day for you scores ${TYPICAL_SCORE}. Today was moved most by ${names.join(" and ")}.`;
}

const signed = (points: number) => `${points > 0 ? "+" : "−"}${Math.abs(points)}`;

function useCountUp(target: number | null, enabled: boolean) {
  // Starts at the real number, so it is right without JavaScript and for screen readers.
  const [shown, setShown] = useState(target);
  const first = useRef(true);
  useEffect(() => {
    const animate = first.current && enabled && target !== null && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    first.current = false;
    if (!animate) {
      setShown(target);
      return;
    }
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - began) / 900);
      setShown(Math.round(target * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); setShown(target); };
  }, [target, enabled]);
  return shown;
}

export function TodayHero({ greeting, dateLabel, readiness, history }: {
  greeting: string;
  dateLabel: string;
  readiness: Readiness;
  history: HistoryDay[];
}) {
  const [view, setView] = useState<HaloView>("score");
  useMood(HALO_MOODS[view]);
  const part = readiness.parts.find((item) => item.key === view) ?? null;
  return (
    <section aria-label="Today" className="grid items-center gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(420px,540px)] xl:grid-cols-[minmax(0,1fr)_540px_minmax(0,300px)]">
      <div className="rise order-1 max-w-xl">
        <p className="text-sm font-medium text-muted">{greeting} · {dateLabel}</p>
        <h1 className="mt-4 text-[clamp(2.75rem,6vw,4.75rem)] font-semibold leading-[0.98] tracking-[-0.045em]">{headline(readiness)}</h1>
        <p className="mt-5 max-w-md text-[17px] leading-7 text-muted">{explanation(readiness)}</p>
        <p className="mt-4 max-w-md text-xs leading-5 text-muted">{readiness.kind === "recovery" && "Your recovery trend uses resting heart rate and time asleep, because Google Health passes on no HRV. It is a rougher guide than a readiness score. "}This compares you with yourself. It is not medical advice.</p>
      </div>

      <Halo key={view} view={view} readiness={readiness} part={part} history={history} />

      <div className="order-3 lg:col-span-2 xl:col-span-1">
        <div role="group" aria-label="Choose what the ring shows" className={`grid grid-cols-2 gap-3 xl:grid-cols-1 ${readiness.parts.length > 2 ? "lg:grid-cols-4" : ""}`}>
          {readiness.parts.map((item, index) => (
            <SignalButton
              key={item.key}
              part={item}
              selected={view === item.key}
              delay={index * 70}
              onSelect={() => setView(view === item.key ? "score" : item.key)}
            />
          ))}
        </div>
        <p className="mt-3 text-xs leading-5 text-muted xl:min-h-10">
          {view === "score"
            ? "Select a reading to see its last 60 days around the ring."
            : <><AppLink href={`/dashboard/trends?m=${view}`} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">Open the full trend <ArrowRight size={13} /></AppLink>{" · "}<AppAnchor href={guideLink(view)} className="font-semibold text-primary hover:underline">What it means</AppAnchor></>}
        </p>
      </div>
    </section>
  );
}

export function SignalButton({ part, selected, delay, onSelect }: { part: ReadinessPart; selected: boolean; delay: number; onSelect: () => void }) {
  const { key, value, baseline, points } = part;
  const high = baseline && Math.min(baseline.high, SIGNALS[key].plausible[1]);
  const status = value === null ? "No reading" : baseline ? STANDING_TEXT[standing(value, baseline.low, high!)] : "Learning your usual";
  const usual = baseline ? `usually ${formatReading(baseline.low, key)} to ${formatReading(high!, key)}` : "";
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      style={{ animationDelay: `${delay}ms` }}
      className={`rise lift panel min-w-0 p-4 text-left ${selected ? "!border-ink" : ""}`}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate text-xs font-medium text-muted">{SIGNALS[key].label}</span>
        {points !== null && points !== 0 && <span className="text-xs font-medium tabular-nums text-muted">{signed(points)}</span>}
      </span>
      <span className="mt-1 block text-2xl font-semibold tabular-nums tracking-tight">{value === null ? "—" : formatReading(value, key)}</span>
      <span className="mt-3 block">
        {baseline
          ? <RangeBar value={value} low={baseline.low} high={high!} color={HALO_MOODS[key]} label={usual} />
          : <span className="block h-3 rounded-full bg-line/50" />}
      </span>
      <span className="mt-2.5 block text-xs text-muted">{status}</span>
    </button>
  );
}

const SIZE = 560;
const INNER = 176;
const OUTER = 262;
/** The ring runs clockwise from lower left to lower right, leaving a gap for its labels. */
const START = -160;
const SWEEP = 320;

function polar(angle: number, radius: number): [number, number] {
  const radians = ((angle - 90) * Math.PI) / 180;
  // Rounded so the server and the browser write identical markup.
  return [Number((SIZE / 2 + radius * Math.cos(radians)).toFixed(2)), Number((SIZE / 2 + radius * Math.sin(radians)).toFixed(2))];
}

function arcBand(from: number, to: number) {
  const [a, b, c, d] = [polar(START, to), polar(START + SWEEP, to), polar(START + SWEEP, from), polar(START, from)];
  return `M${a}A${to} ${to} 0 1 1 ${b}L${c}A${from} ${from} 0 1 0 ${d}Z`;
}

export function Halo({ view, readiness, part, history }: { view: HaloView; readiness: Readiness; part: ReadinessPart | null; history: HistoryDay[] }) {
  const last = history.length - 1;
  const [active, setActive] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const color = HALO_MOODS[view];
  const band = useMemo((): [number, number] | null => {
    if (view === "score") return USUAL_SCORES;
    return part?.baseline ? [part.baseline.low, Math.min(part.baseline.high, SIGNALS[view].plausible[1])] : null;
  }, [part, view]);
  const { radius, values } = useMemo(() => {
    const readings = history.map((day) => day[view]);
    const known = [...readings.filter((value) => value !== null), ...(band ?? [])];
    const min = Math.min(...known);
    const max = Math.max(...known);
    const room = (max - min || 1) * 0.12;
    const place = (value: number) => INNER + 6 + ((value - min + room) / (max - min + 2 * room || 1)) * (OUTER - INNER - 6);
    return { radius: place, values: readings };
  }, [band, history, view]);
  const format = (value: number | null) => (value === null ? "—" : view === "score" ? String(value) : formatReading(value, view));
  const index = active ?? last;
  const day = history[index];
  const value = values[index] ?? null;
  const counted = useCountUp(readiness.status === "scored" ? readiness.score : null, view === "score");
  const centre = active === null && view === "score" ? (counted === null ? "—" : String(counted)) : format(value);
  const [number, ...units] = centre.split(" ");
  const caption = active !== null ? formatDateKey(day.date, { weekday: "short", month: "short", day: "numeric" }) : view === "score" ? SCORE_NAME[readiness.kind] : SIGNALS[view].label;
  const comparison = value !== null && band ? STANDING_TEXT[standing(value, ...band)] : value === null ? "No reading" : "";

  function point(event: React.PointerEvent) {
    const box = svg.current!.getBoundingClientRect();
    const x = event.clientX - (box.left + box.width / 2);
    const y = event.clientY - (box.top + box.height / 2);
    const distance = Math.hypot(x, y) / (box.width / SIZE);
    if (distance < INNER - 30 || distance > SIZE / 2) return setActive(null);
    const angle = (Math.atan2(y, x) * 180) / Math.PI + 90;
    const along = ((angle > 180 ? angle - 360 : angle) - START) / SWEEP;
    setActive(along < -0.02 || along > 1.02 ? null : Math.round(Math.max(0, Math.min(1, along)) * last));
  }
  function key(event: React.KeyboardEvent) {
    const next = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(Math.max(0, Math.min(last, next)));
  }

  return (
    <div className="pop relative order-2 mx-auto aspect-square w-full max-w-[540px]">
      <Aura variant="orb" colors={ORB[color]} className="absolute inset-[17%] h-[66%] w-[66%]" />
      <svg
        ref={svg}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        tabIndex={0}
        role="slider"
        aria-label={`${view === "score" ? SCORE_NAME[readiness.kind] : SIGNALS[view].label}, last ${history.length} days`}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={index}
        aria-valuetext={`${formatDateKey(day.date, { month: "long", day: "numeric" })}: ${format(value)}. ${comparison}`}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={() => setActive(null)}
        onKeyDown={key}
        onBlur={() => setActive(null)}
        className={`relative block h-full w-full cursor-crosshair touch-pan-y overflow-visible rounded-[40px] ${SIGNAL_TEXT[color]}`}
      >
        {band && <path d={arcBand(radius(band[0]), radius(band[1]))} fill="currentColor" opacity="0.13" />}
        {values.map((reading, position) => {
          const angle = START + (position / Math.max(1, last)) * SWEEP;
          const [x1, y1] = polar(angle, INNER);
          const [x2, y2] = polar(angle, reading === null ? INNER : radius(reading));
          const marked = position === index;
          return (
            <g key={history[position].date} className="pop" style={{ animationDelay: `${position * 9}ms` }}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={marked ? 8 : 4.5} strokeLinecap="round" opacity={reading === null ? 0.25 : marked ? 1 : 0.3 + 0.5 * (position / last)} />
              {marked && reading !== null && <circle cx={x2} cy={y2} r="9" className="fill-ink" />}
            </g>
          );
        })}
        <g className="fill-muted text-[14px] max-sm:text-[19px]" textAnchor="middle">
          <text x={polar(START, OUTER)[0]} y={SIZE - 10}>{formatDateKey(history[0].date)}</text>
          <text x={polar(START + SWEEP, OUTER)[0]} y={SIZE - 10}>Today</text>
        </g>
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-content-center justify-items-center text-center" aria-hidden="true">
        <span className="text-sm font-medium text-ink/80">{caption}</span>
        <span className={`mt-1 font-semibold leading-none tracking-[-0.05em] tabular-nums ${centre.length > 4 ? "text-[clamp(2.5rem,9vw,4rem)]" : "text-[clamp(4.5rem,17vw,7.5rem)]"}`}>
          {view === "sleepDurationMin" ? centre : number}
          {view !== "sleepDurationMin" && units.length > 0 && <span className="ml-1 text-xl font-medium tracking-normal">{units.join(" ")}</span>}
        </span>
        <span className="mt-2 text-sm text-ink/80">{comparison}</span>
      </div>
    </div>
  );
}
