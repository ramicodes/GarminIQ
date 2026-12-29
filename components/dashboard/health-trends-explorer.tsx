"use client";

import { X, ZoomOut } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMood, type Mood } from "@/components/visual/backdrop";
import { RangeBar } from "@/components/visual/range-bar";
import { addDays, dateFromKey, formatDateKey } from "@/lib/dates";
import { formatGuideValue, GUIDE_SIGNALS, guideLink, type Shift } from "@/lib/guide";
import { standing, STANDING_TEXT } from "@/lib/today";
import { comparePeriods, TREND_KEYS, TREND_RANGES, trendPoints, type TrendData, type TrendKey, type TrendPoint } from "@/lib/trends";

export interface WeekVerdict {
  week: number | null;
  usual: [number, number] | null;
  comparison: Shift | null;
}

const MOODS: Record<TrendKey, Mood> = {
  hrvMs: "heart", restingHeartRateBpm: "heart", sleepDurationMin: "sleep", sleepScore: "sleep", steps: "move", stressAvg: "ready",
};
/** Shared by both charts so that a day sits at the same place in each. */
const AXIS_PADDING = { left: 8, right: 8 };
const MIN_ZOOM_DAYS = 7;
const lowerLabel = (key: TrendKey) => (key === "hrvMs" ? "HRV" : GUIDE_SIGNALS[key].label.toLowerCase());
const minutesText = (value: number) => (value < 60 ? `${Math.round(value)} min` : formatGuideValue(value, "sleepDurationMin"));
const longDate = (key: string) => formatDateKey(key, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

export function HealthTrendsExplorer({ data, verdicts, initialMeasure, initialRange }: {
  data: TrendData;
  verdicts: Record<TrendKey, WeekVerdict>;
  initialMeasure: TrendKey;
  initialRange: number;
}) {
  const last = data.trainingMinutes.length - 1;
  const startOf = useCallback((days: number) => Math.max(0, last - days + 1), [last]);
  const [measure, setMeasure] = useState(initialMeasure);
  const [range, setRange] = useState(initialRange);
  const [zoom, setZoom] = useState<[number, number] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<[string, string] | null>(null);
  const color = `rgb(var(--${MOODS[measure]}))`;
  useMood(MOODS[measure]);

  const [from, to] = zoom ?? [startOf(range), last];
  const points = useMemo(() => trendPoints(data, measure, from, to), [data, from, measure, to]);
  const period = useMemo(() => comparePeriods(data, measure, from, to), [data, from, measure, to]);
  const weekly = points.length > 0 && points[0].from !== points[0].to;
  const format = (value: number) => formatGuideValue(value, measure);
  const domain = useMemo(() => {
    const all = points.flatMap(({ value, average, band }) => [value, average, ...(band ?? [])]).filter((value) => value !== null);
    if (!all.length) return [0, 1];
    const [min, max] = [Math.min(...all), Math.max(...all)];
    const room = (max - min || 1) * 0.08;
    return [Math.max(0, min - room), max + room];
  }, [points]);

  function remember(nextMeasure: TrendKey, nextRange: number) {
    // Kept in the address, so a reload or a shared link opens the same view.
    window.history.replaceState(null, "", `?m=${nextMeasure}&r=${nextRange === Infinity ? "all" : nextRange}`);
  }
  function choose(next: TrendKey) {
    setMeasure(next);
    remember(next, range);
  }
  function chooseRange(next: number) {
    setRange(next);
    setZoom(null);
    remember(measure, next);
  }
  function finishDrag() {
    if (!drag) return;
    const picked = drag.map((day) => points.findIndex((point) => point.from === day)).sort((a, b) => a - b);
    setDrag(null);
    if (picked[0] < 0) return;
    if (picked[0] === picked[1]) return setSelected(points[picked[0]].to);
    const start = indexOf(points[picked[0]].from);
    const end = indexOf(points[picked[1]].to);
    setZoom([Math.min(start, Math.max(0, end - MIN_ZOOM_DAYS + 1)), end]);
  }
  const indexOf = (day: string) => Math.round((dateFromKey(day).getTime() - dateFromKey(data.start).getTime()) / 86_400_000);

  const difference = period.average !== null && period.previous !== null ? period.average - period.previous : null;
  const tick = (day: string) => formatDateKey(day, to - from > 200 ? { month: "short", year: "2-digit" } : { month: "short", day: "numeric" });
  const hasReadings = points.some((point) => point.value !== null);

  return (
    <div className="space-y-5 sm:space-y-6">
      <Summary measure={measure} verdict={verdicts[measure]} />

      <div role="group" aria-label="Health measure" className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 pt-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-6">
        {TREND_KEYS.map((key) => (
          <MeasureCard key={key} measure={key} data={data} from={from} to={to} selected={measure === key} onSelect={() => choose(key)} />
        ))}
      </div>

      <section className="panel p-4 sm:p-8" aria-label={`${GUIDE_SIGNALS[measure].label} over time`}>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div>
            <div className="text-sm text-muted">Average, {formatDateKey(addDays(data.start, from), { month: "short", day: "numeric", year: "numeric" })} to {formatDateKey(addDays(data.start, to), { month: "short", day: "numeric", year: "numeric" })}</div>
            <div className="mt-1 text-5xl font-semibold tabular-nums tracking-[-0.04em]">{period.average === null ? "—" : format(period.average)}</div>
            <div className="mt-2 text-sm text-muted">
              {from === 0
                ? "Your whole history"
                : difference === null
                ? "Not enough earlier readings to compare with"
                : format(Math.abs(difference)) === format(0) ? `The same as the ${period.days} days before` : `${difference < 0 ? "−" : "+"}${format(Math.abs(difference))} against the ${period.days} days before`}
              {" · "}{period.recorded} of {period.days} days recorded
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {zoom && (
              <button type="button" onClick={() => setZoom(null)} className="flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-on-primary">
                <ZoomOut size={16} /> Reset zoom
              </button>
            )}
            <div role="group" aria-label="Time range" className="flex rounded-full bg-canvas/70 p-1">
              {TREND_RANGES.map(({ days, label }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={!zoom && range === days}
                  onClick={() => chooseRange(days)}
                  className={`rounded-full px-3 py-2 text-sm font-medium transition-colors sm:px-4 ${!zoom && range === days ? "bg-ink text-canvas" : "text-muted hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {hasReadings ? (
          <>
            <div className="mt-6 h-[300px] w-full select-none sm:h-[400px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={points}
                  syncId="trend"
                  margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
                  className="cursor-crosshair"
                  onMouseDown={(state) => { if (state?.activeLabel) setDrag([state.activeLabel, state.activeLabel]); }}
                  onMouseMove={(state) => { if (drag && state?.activeLabel && state.activeLabel !== drag[1]) setDrag([drag[0], state.activeLabel]); }}
                  onMouseUp={finishDrag}
                  onMouseLeave={() => setDrag(null)}
                >
                  <defs>
                    <linearGradient id="usual" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0" stopColor={color} stopOpacity="0.26" />
                      <stop offset="1" stopColor={color} stopOpacity="0.1" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgb(var(--line))" strokeOpacity={0.6} vertical={false} />
                  <XAxis dataKey="from" tickFormatter={tick} tickLine={false} axisLine={false} tick={{ fill: "rgb(var(--muted))", fontSize: 12 }} minTickGap={44} scale="point" padding={AXIS_PADDING} />
                  <YAxis
                    domain={domain}
                    tickFormatter={(value: number) => (measure === "steps" ? `${Math.round(value / 1000)}k` : measure === "sleepDurationMin" ? `${(value / 60).toFixed(1)}h` : String(Math.round(value)))}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "rgb(var(--muted))", fontSize: 12 }}
                    width={42}
                    tickCount={5}
                  />
                  <Tooltip cursor={{ stroke: "rgb(var(--ink))", strokeOpacity: 0.45 }} content={<PointTooltip measure={measure} weekly={weekly} />} />
                  <Area dataKey="band" type="monotone" stroke="none" fill="url(#usual)" isAnimationActive={false} activeDot={false} />
                  {!weekly && (
                    <Line dataKey="value" stroke="none" dot={{ r: points.length > 120 ? 1.8 : 3, fill: color, fillOpacity: 0.55, stroke: "none" }} activeDot={{ r: 6, fill: color, stroke: "rgb(var(--surface))", strokeWidth: 3 }} isAnimationActive={false} />
                  )}
                  <Line dataKey="average" type="monotone" stroke={color} strokeWidth={3} strokeLinecap="round" dot={false} activeDot={weekly ? { r: 6, fill: color, stroke: "rgb(var(--surface))", strokeWidth: 3 } : false} animationDuration={700} />
                  {selected && <ReferenceLine x={points.find((point) => point.from <= selected && point.to >= selected)?.from} stroke="rgb(var(--ink))" strokeWidth={1.5} />}
                  {drag && drag[0] !== drag[1] && <ReferenceArea x1={drag[0]} x2={drag[1]} fill="rgb(var(--primary))" fillOpacity={0.25} />}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 text-xs font-medium text-muted">Training{weekly ? " per week" : ""}</div>
            <div className="h-[72px] w-full" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={points} syncId="trend" margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <XAxis dataKey="from" hide scale="point" padding={AXIS_PADDING} />
                  <YAxis width={42} tick={false} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: "rgb(var(--ink))", fillOpacity: 0.12 }} content={() => null} />
                  <Bar dataKey="trainingMinutes" fill="rgb(var(--move))" radius={[3, 3, 0, 0]} barSize={points.length > 120 ? 2 : points.length > 60 ? 6 : 12} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted">
              <li className="flex items-center gap-2"><span className="h-3 w-5 rounded-sm" style={{ background: color, opacity: 0.25 }} /> Your usual range at the time</li>
              <li className="flex items-center gap-2"><span className="h-[3px] w-5 rounded-full" style={{ background: color }} /> {weekly ? "Weekly average" : "7-day average"}</li>
              {!weekly && <li className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: color, opacity: 0.6 }} /> One day</li>}
              <li className="hidden sm:block">Drag to zoom. Click a day for its details. Gaps are days without a reading.</li>
              <li className="sm:hidden">Tap a day for its details. Gaps are days without a reading.</li>
            </ul>
          </>
        ) : (
          <div className="mt-6 grid h-[300px] place-content-center rounded-card bg-canvas/60 px-5 text-center">
            <p className="font-semibold">No {lowerLabel(measure)} readings in this period</p>
            <p className="mt-1 text-sm text-muted">Choose a longer range or another measure.</p>
          </div>
        )}
      </section>

      {selected && <DayDetails data={data} index={indexOf(selected)} onClose={() => setSelected(null)} />}
      <p className="text-xs leading-5 text-muted">
        Training and a change in a reading can happen together without one causing the other. This describes your readings and is not medical advice.{" "}
        <a href={guideLink(measure)} className="font-semibold text-primary hover:underline">What {lowerLabel(measure)} {measure === "steps" ? "mean" : "means"}</a>
      </p>
    </div>
  );
}

function Summary({ measure, verdict: { week, usual, comparison } }: { measure: TrendKey; verdict: WeekVerdict }) {
  const label = lowerLabel(measure);
  const verb = measure === "steps" ? "are" : "is";
  const headline = comparison === "usual" ? `Your ${label} ${verb} close to usual.`
    : comparison ? `Your ${label} ${verb} ${comparison} than usual.`
      : week === null ? `Too few ${label} readings this week.` : `Learning your usual ${label}.`;
  return (
    <header className="pb-2">
      <h1 className="max-w-4xl text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.04em]">{headline}</h1>
      <p className="mt-4 text-[17px] text-muted">
        {week !== null && `Your 7-day average is ${formatGuideValue(week, measure)}`}
        {week !== null && usual && `, and your usual range is ${formatGuideValue(Math.max(usual[0], GUIDE_SIGNALS[measure].plausible[0]), measure)} to ${formatGuideValue(Math.min(usual[1], GUIDE_SIGNALS[measure].plausible[1]), measure)}`}
        {week !== null && "."}
      </p>
    </header>
  );
}

function MeasureCard({ measure, data, from, to, selected, onSelect }: {
  measure: TrendKey; data: TrendData; from: number; to: number; selected: boolean; onSelect: () => void;
}) {
  const { average } = useMemo(() => comparePeriods(data, measure, from, to), [data, from, measure, to]);
  const path = useMemo(() => {
    const count = 28;
    const values = data.series[measure].values;
    const size = (to - from + 1) / count;
    const buckets = Array.from({ length: count }, (_, index) => {
      const part = values.slice(Math.floor(from + index * size), Math.max(Math.floor(from + index * size) + 1, Math.floor(from + (index + 1) * size))).filter((value) => value !== null);
      return part.length ? part.reduce((sum, value) => sum + value, 0) / part.length : null;
    });
    const known = buckets.filter((value) => value !== null);
    const min = Math.min(...known);
    const span = Math.max(...known) - min || 1;
    return buckets.map((value, index) => (value === null ? "" : `${index && buckets[index - 1] !== null ? "L" : "M"}${((index / (count - 1)) * 100).toFixed(1)},${(30 - ((value - min) / span) * 26).toFixed(1)}`)).join("");
  }, [data, from, measure, to]);
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`lift panel w-40 shrink-0 snap-start p-4 text-left sm:w-auto ${selected ? "!border-ink" : ""}`}
    >
      <span className="block truncate text-xs font-medium text-muted">{GUIDE_SIGNALS[measure].label}</span>
      <span className="mt-1 block text-xl font-semibold tabular-nums tracking-tight">{average === null ? "—" : formatGuideValue(average, measure)}</span>
      <svg viewBox="-2 0 104 34" preserveAspectRatio="none" className="mt-3 h-9 w-full" aria-hidden="true">
        <path d={path} fill="none" stroke={`rgb(var(--${MOODS[measure]}))`} strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </button>
  );
}

function PointTooltip({ active, payload, measure, weekly }: { active?: boolean; payload?: Array<{ payload: TrendPoint }>; measure: TrendKey; weekly: boolean }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  const { value, average, band, trainingMinutes } = point;
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-xs text-muted shadow-card">
      <div>{weekly ? `Week to ${longDate(point.to)}` : longDate(point.from)}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums text-ink">{value === null ? "No reading" : formatGuideValue(value, measure)}</div>
      {value !== null && band && <div className="font-medium text-ink">{STANDING_TEXT[standing(value, ...band)]}</div>}
      {band && <div className="mt-1 tabular-nums">Usual {formatGuideValue(band[0], measure)} to {formatGuideValue(band[1], measure)}</div>}
      {!weekly && average !== null && <div className="tabular-nums">7-day average {formatGuideValue(average, measure)}</div>}
      {trainingMinutes ? <div className="tabular-nums">Training {minutesText(trainingMinutes)}</div> : null}
    </div>
  );
}

function DayDetails({ data, index, onClose }: { data: TrendData; index: number; onClose: () => void }) {
  const training = data.trainingMinutes[index];
  return (
    <section aria-live="polite" className="rise panel p-5 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{longDate(addDays(data.start, index))}</h2>
          <p className="mt-1 text-sm text-muted">{training === null ? "Nothing recorded" : training ? `${minutesText(training)} of training` : "No workout"}</p>
        </div>
        <button type="button" aria-label="Close day details" onClick={onClose} className="grid size-10 place-items-center rounded-full text-muted hover:bg-primary-soft hover:text-ink"><X size={18} /></button>
      </div>
      <dl className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
        {TREND_KEYS.map((key) => {
          const { values, low, high } = data.series[key];
          const [value, from, to] = [values[index], low[index], high[index]];
          const usual = from !== null && to !== null ? `Usually ${formatGuideValue(from, key)} to ${formatGuideValue(to, key)}` : "Learning your usual";
          return (
            <div key={key}>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-sm text-muted">{GUIDE_SIGNALS[key].label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{value === null ? "No reading" : formatGuideValue(value, key)}</dd>
              </div>
              <dd className="mt-2">
                {from !== null && to !== null && <RangeBar value={value} low={from} high={to} color={MOODS[key]} label={usual} />}
                <span className="mt-2 block text-xs text-muted">{usual}</span>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
