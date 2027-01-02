"use client";

import { useState } from "react";
import { Halo, HALO_MOODS, SignalButton, type HaloView } from "@/components/dashboard/today/today-hero";
import { useMood } from "@/components/visual/backdrop";
import type { SignalKey } from "@/lib/baseline";
import { addDays } from "@/lib/dates";
import type { Readiness } from "@/lib/readiness";
import type { HistoryDay } from "@/lib/today";

const range = (center: number, low: number, high: number) => ({ center, low, high, readings: 58, scaledCenter: center, spread: (high - low) / 2 });

/** Invented numbers. Nothing here comes from a real person. */
const SAMPLE: Readiness = {
  kind: "readiness",
  status: "scored",
  score: 88,
  parts: [
    { key: "hrvMs", value: 80, baseline: range(71, 56, 86), points: 7 },
    { key: "sleepScore", value: 91, baseline: range(83, 71, 95), points: 5 },
    { key: "restingHeartRateBpm", value: 50, baseline: range(52, 48, 56), points: 4 },
    { key: "sleepDurationMin", value: 453, baseline: range(431, 382, 479), points: 2 },
  ],
};

const wave = (index: number, seed: number) => Math.sin(index * 0.42 + seed) * 0.55 + Math.sin(index * 1.7 + seed * 3) * 0.45;
const HISTORY: HistoryDay[] = Array.from({ length: 60 }, (_, index) => {
  const last = index === 59;
  const reading = (position: number) => {
    const { value, baseline } = SAMPLE.parts[position];
    return last ? value : Math.round(baseline!.center + wave(index, position + 1) * (baseline!.high - baseline!.low) * 0.55);
  };
  return {
    date: addDays("2026-01-01", index),
    score: last ? 88 : Math.round(70 + wave(index, 1) * 18),
    hrvMs: reading(0), sleepScore: reading(1), restingHeartRateBpm: reading(2), sleepDurationMin: reading(3),
  } satisfies Record<SignalKey | "score", number | null> & { date: string };
});

/** The app's own readiness ring, running on sample data. */
export function LivePreview() {
  const [view, setView] = useState<HaloView>("score");
  useMood(HALO_MOODS[view]);
  return (
    <figure>
      <Halo key={view} view={view} readiness={SAMPLE} part={SAMPLE.parts.find(({ key }) => key === view) ?? null} history={HISTORY} />
      <div role="group" aria-label="Choose what the sample ring shows" className="mt-4 grid grid-cols-2 gap-3">
        {SAMPLE.parts.map((part, index) => (
          <SignalButton key={part.key} part={part} selected={view === part.key} delay={index * 70} onSelect={() => setView(view === part.key ? "score" : part.key)} />
        ))}
      </div>
      <figcaption className="mt-3 text-center text-xs text-muted">Made-up sample data. Select a reading to try it.</figcaption>
    </figure>
  );
}
