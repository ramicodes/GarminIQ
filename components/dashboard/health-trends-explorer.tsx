"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";

export interface HealthTrendPoint {
  date: string;
  hrvMs: number | null;
  sleepScore: number | null;
  restingHeartRateBpm: number | null;
  steps: number | null;
  bodyBattery: number | null;
}

const metrics = [
  { key: "hrvMs", label: "Heart-rate variability", unit: "ms", color: "#086b68" },
  { key: "sleepScore", label: "Sleep score", unit: "score", color: "#285f86" },
  { key: "restingHeartRateBpm", label: "Resting heart rate", unit: "bpm", color: "#76500f" },
  { key: "steps", label: "Steps", unit: "steps", color: "#5b4b8a" },
  { key: "bodyBattery", label: "Body battery", unit: "%", color: "#8b3532" },
] as const;

const ranges = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
  { days: Infinity, label: "All" },
];

export function HealthTrendsExplorer({ data }: { data: HealthTrendPoint[] }) {
  const [metricKey, setMetricKey] = useState<(typeof metrics)[number]["key"]>("hrvMs");
  const [days, setDays] = useState(30);
  const metric = metrics.find((item) => item.key === metricKey)!;
  const chartData = useMemo(() => (days < data.length ? data.slice(-days) : data), [data, days]);
  const values = chartData.map((point) => point[metricKey]).filter((value): value is number => value != null);
  const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  const first = values[0];
  const last = values.at(-1);
  const change = first != null && last != null ? last - first : null;

  return (
    <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <label className="block max-w-sm text-xs font-semibold text-muted">
          HEALTH MEASURE
          <select
            value={metricKey}
            onChange={(event) => setMetricKey(event.target.value as typeof metricKey)}
            className="mt-1.5 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink outline-none focus:border-teal focus:ring-2 focus:ring-teal/20"
          >
            {metrics.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-canvas p-1" aria-label="Trend range">
          {ranges.map(({ days: range, label }) => (
            <Button
              key={range}
              size="sm"
              variant="ghost"
              aria-pressed={days === range}
              onClick={() => setDays(range)}
              className={days === range ? "bg-teal-soft text-teal hover:bg-teal-soft" : ""}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Summary label={`Average ${metric.unit}`} value={average == null ? "—" : average.toFixed(metricKey === "steps" ? 0 : 1)} />
        <Summary label="Change in period" value={change == null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(metricKey === "steps" ? 0 : 1)} ${metric.unit}`} />
        <Summary label="Days recorded" value={String(values.length)} />
      </div>
      {chartData.length && values.length ? (
        <div className="mt-6 h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="#e5ebea" vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#536365", fontSize: 10 }} minTickGap={28} />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: "#536365", fontSize: 10 }} width={48} />
              <Tooltip
                contentStyle={{ border: "1px solid #d8e1e0", borderRadius: 8, fontSize: 12, color: "#182526" }}
                formatter={(value) => [`${value} ${metric.unit}`, metric.label]}
              />
              <Line dataKey={metricKey} name={metric.label} type="monotone" stroke={metric.color} strokeWidth={2.5} dot={false} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-5 grid h-[320px] place-items-center rounded-lg bg-canvas px-5 text-center">
          <p className="text-sm font-semibold">No {metric.label.toLowerCase()} readings in this period</p>
          <p className="mt-1 max-w-sm text-xs leading-5 text-muted">
            Select another measure, connect Garmin, or load sample metrics to see this trend.
          </p>
        </div>
      )}
      <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
        Change compares the first and last available reading. It is descriptive, not medical advice.
      </p>
    </section>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-2 text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}
