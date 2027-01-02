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
type Weights = Array<{ key: SignalKey; points: number; required: boolean }>;
const WEIGHTS: Record<ScoreKind, Weights> = {
  readiness: [
    { key: "hrvMs", points: 7, required: true },
    { key: "sleepScore", points: 5, required: true },
    { key: "restingHeartRateBpm", points: 5, required: false },
    { key: "sleepDurationMin", points: 3, required: false },
  ],
  recovery: [
    { key: "restingHeartRateBpm", points: 10, required: true },
    { key: "sleepDurationMin", points: 10, required: true },
  ],
};

/** Google Health passes on no HRV and no sleep score, so people who use it get a plainer score under its own name. */
export type ScoreKind = "readiness" | "recovery";
export const SCORE_NAME: Record<ScoreKind, string> = { readiness: "Morning readiness", recovery: "Recovery trend" };

export interface ReadinessPart {
  key: SignalKey;
  value: number | null;
  baseline: Baseline | null;
  /** Whole points added to or taken from the typical score; null when the signal was not used. */
  points: number | null;
}

export type Readiness = { kind: ScoreKind; parts: ReadinessPart[] } & (
  | { status: "scored"; score: number }
  | { status: "missing"; missing: SignalKey[] }
  | { status: "learning"; readings: number; needed: number }
);

/** Recovery only when the last 60 days hold no HRV or sleep score, but do hold the other readings. */
export function scoreKind(days: readonly DayRecord[]): ScoreKind {
  const has = (...keys: SignalKey[]) => keys.some((key) => countReadings(days, days.length, key) > 0);
  return !has("hrvMs", "sleepScore") && has("restingHeartRateBpm", "sleepDurationMin") ? "recovery" : "readiness";
}

/** Scores the last day in the list against the days before it. */
export function computeReadiness(days: readonly DayRecord[], kind: ScoreKind = scoreKind(days)): Readiness {
  const weights = WEIGHTS[kind];
  const index = days.length - 1;
  const today = days[index];
  const parts = weights.map(({ key, points }): ReadinessPart => {
    const value = today ? plausibleReading(today, key) : null;
    const baseline = baselineBefore(days, index, key);
    if (value === null || !baseline) return { key, value, baseline, points: null };
    const deviation = Math.max(-MAX_BELOW, Math.min(MAX_ABOVE, favourableDeviation(value, baseline, key)));
    // Avoids negative zero, which would display as "-0".
    return { key, value, baseline, points: Math.round(deviation * points) || 0 };
  });

  const required = weights.filter((weight) => weight.required).map((weight) => weight.key);
  if (required.some((key) => !parts.find((part) => part.key === key)?.baseline)) {
    const readings = Math.min(...required.map((key) => countReadings(days, index, key)));
    return { kind, status: "learning", readings, needed: MIN_BASELINE_READINGS, parts };
  }
  const missing = required.filter((key) => parts.find((part) => part.key === key)?.value === null);
  if (missing.length) return { kind, status: "missing", missing, parts };

  const total = parts.reduce((sum, part) => sum + (part.points ?? 0), TYPICAL_SCORE);
  return { kind, status: "scored", score: Math.max(0, Math.min(100, total)), parts };
}
