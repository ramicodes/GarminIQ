"use client";

import { Area, Bar, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDateKey } from "@/lib/dates";
import { formatGuideValue } from "@/lib/guide";
import { standing, STANDING_TEXT } from "@/lib/today";
import type { TrendKey, TrendPoint } from "@/lib/trends";

/** Shared by both charts so that a day sits at the same place in each. */
const AXIS_PADDING = { left: 8, right: 8 };
const minutesText = (value: number) => (value < 60 ? `${Math.round(value)} min` : formatGuideValue(value, "sleepDurationMin"));
const longDate = (key: string) => formatDateKey(key, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

export default function TrendCharts({ measure, points, weekly, domain, color, tick, selected, drag, onDragStart, onDragMove, onDragEnd, onDragCancel }: {
  measure: TrendKey;
  points: TrendPoint[];
  weekly: boolean;
  domain: number[];
  color: string;
  tick: (day: string) => string;
  selected: string | null;
  drag: [string, string] | null;
  onDragStart: (day: string) => void;
  onDragMove: (day: string) => void;
  onDragEnd: () => void;
  onDragCancel: () => void;
}) {
  return (
    <>
      <div className="h-[300px] w-full select-none sm:h-[400px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={points}
            syncId="trend"
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
            className="cursor-crosshair"
            onMouseDown={(state) => { if (state?.activeLabel) onDragStart(state.activeLabel); }}
            onMouseMove={(state) => { if (state?.activeLabel) onDragMove(state.activeLabel); }}
            onMouseUp={onDragEnd}
            onMouseLeave={onDragCancel}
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
    </>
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
