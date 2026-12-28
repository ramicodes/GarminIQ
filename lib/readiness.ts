import {
  baselineBefore,
  countReadings,
  favourableDeviation,
  MIN_BASELINE_READINGS,
  plausibleReading,
  type Baseline,
  type DayRecord,
  type SignalKey,
} from "@/lib/baseline";

/** The score on a day when every signal matches the person's usual level. */
export const TYPICAL_SCORE = 70;
/** Limits how far one signal can move the score, so a single odd reading cannot dominate. */
const MAX_BELOW = 3;
const MAX_ABOVE = 1.5;
/** Points per spread. These add up to 20, which keeps the score between 10 and 100. */
const WEIGHTS: Array<{ key: SignalKey; points: number; required: boolean }> = [
  { key: "hrvMs", points: 7, required: true },
  { key: "sleepScore", points: 5, required: true },
  { key: "restingHeartRateBpm", points: 5, required: false },
  { key: "sleepDurationMin", points: 3, required: false },
];

export interface ReadinessPart {
  key: SignalKey;
  value: number | null;
  baseline: Baseline | null;
  /** Whole points added to or taken from the typical score; null when the signal was not used. */
  points: number | null;
}

export type Readiness =
  | { status: "scored"; score: number; parts: ReadinessPart[] }
  | { status: "missing"; missing: SignalKey[]; parts: ReadinessPart[] }
  | { status: "learning"; readings: number; needed: number; parts: ReadinessPart[] };

/** Scores the last day in the list against the days before it. */
export function computeReadiness(days: readonly DayRecord[]): Readiness {
  const index = days.length - 1;
  const today = days[index];
  const parts = WEIGHTS.map(({ key, points }): ReadinessPart => {
    const value = today ? plausibleReading(today, key) : null;
    const baseline = baselineBefore(days, index, key);
    if (value === null || !baseline) return { key, value, baseline, points: null };
    const deviation = Math.max(-MAX_BELOW, Math.min(MAX_ABOVE, favourableDeviation(value, baseline, key)));
    // Avoids negative zero, which would display as "-0".
    return { key, value, baseline, points: Math.round(deviation * points) || 0 };
  });

  const required = WEIGHTS.filter((weight) => weight.required).map((weight) => weight.key);
  if (required.some((key) => !parts.find((part) => part.key === key)?.baseline)) {
    const readings = Math.min(...required.map((key) => countReadings(days, index, key)));
    return { status: "learning", readings, needed: MIN_BASELINE_READINGS, parts };
  }
  const missing = required.filter((key) => parts.find((part) => part.key === key)?.value === null);
  if (missing.length) return { status: "missing", missing, parts };

  const total = parts.reduce((sum, part) => sum + (part.points ?? 0), TYPICAL_SCORE);
  return { status: "scored", score: Math.max(0, Math.min(100, total)), parts };
}
