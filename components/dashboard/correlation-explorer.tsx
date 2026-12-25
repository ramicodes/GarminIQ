"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Waypoints } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface CorrelationPoint {
  date: string;
  recorded: boolean;
  hrvMs: number | null;
  sleepScore: number | null;
  restingHeartRateBpm: number | null;
  trainingMinutes: number;
}

const ranges = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

export function CorrelationExplorer({ data }: { data: CorrelationPoint[] }) {
  const [range, setRange] = useState(30);
  // The series has one entry per calendar day, so slicing selects days rather than records.
  const chartData = useMemo(() => data.slice(-range), [data, range]);
  const recordedDays = chartData.filter((point) => point.recorded).length;

  return (
    <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-muted">
            <Waypoints size={15} className="text-teal" /> PATTERNS &amp; CORRELATIONS
          </div>
          <h2 className="mt-2 text-lg font-semibold tracking-tight">Recovery over time</h2>
          <p className="mt-1 text-xs text-muted">See how sleep and training load move alongside HRV.</p>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-canvas p-1">
          {ranges.map(({ days, label }) => (
            <Button
              key={days}
              onClick={() => setRange(days)}
              size="sm"
              variant={range === days ? "outline" : "ghost"}
              className={`rounded-md ${
                range === days ? "bg-teal-soft text-teal shadow-sm hover:bg-teal-soft" : ""
              }`}
              aria-pressed={range === days}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      {recordedDays ? (
        <div className="mt-6 h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 6, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="#e5ebea" vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#536365", fontSize: 10 }} minTickGap={28} />
              <YAxis yAxisId="left" tickLine={false} axisLine={false} tick={{ fill: "#536365", fontSize: 10 }} width={34} />
              <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} tick={{ fill: "#536365", fontSize: 10 }} width={30} />
              <Tooltip
                contentStyle={{ border: "1px solid #d8e1e0", borderRadius: 8, fontSize: 12, color: "#182526" }}
                labelStyle={{ color: "#182526", fontWeight: 600 }}
              />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
              <Line yAxisId="left" type="monotone" dataKey="hrvMs" name="HRV (ms)" stroke="#086b68" strokeWidth={2.5} dot={false} connectNulls />
              <Line yAxisId="right" type="monotone" dataKey="sleepScore" name="Sleep score" stroke="#285f86" strokeWidth={2} dot={false} connectNulls />
              <Line yAxisId="right" type="monotone" dataKey="trainingMinutes" name="Training minutes" stroke="#76500f" strokeWidth={2} strokeDasharray="4 4" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-6 grid h-[270px] place-items-center rounded-lg bg-canvas text-center">
          <div>
            <Waypoints size={24} className="mx-auto text-muted" />
            <p className="mt-3 text-sm font-medium">No readings in this period</p>
            <p className="mt-1 text-xs text-muted">Sync Garmin or choose a longer range.</p>
          </div>
        </div>
      )}
      <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-xs text-muted">
        <span>{recordedDays} of {range} days have readings</span>
        <a href="/dashboard/trends" className="font-medium text-teal hover:underline">Explore metrics</a>
      </div>
    </section>
  );
}
