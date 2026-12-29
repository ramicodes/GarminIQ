import type { DayRecord } from "./baseline";
import { lastDays } from "./dates";

/** Repeatable bell-shaped noise for tests. */
export function noise(seed: number) {
  let state = seed >>> 0;
  const uniform = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state + 0.5) / 0x1_0000_0000;
  };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

/** Ordinary days around a steady level, ending on December 24, 2026. */
export function ordinaryDays(count: number, seed = 1, level: Partial<Omit<DayRecord, "date">> = {}): DayRecord[] {
  const next = noise(seed);
  return lastDays("2026-12-24", count).map((date) => ({
    date,
    hrvMs: Math.round((level.hrvMs ?? 60) * Math.exp(0.1 * next())),
    restingHeartRateBpm: Math.round((level.restingHeartRateBpm ?? 50) + 2 * next()),
    sleepScore: Math.max(1, Math.min(100, Math.round((level.sleepScore ?? 80) + 6 * next()))),
    sleepDurationMin: Math.round((level.sleepDurationMin ?? 430) + 35 * next()),
    trainingMinutes: Math.max(0, Math.round((level.trainingMinutes ?? 40) + 30 * next())),
  }));
}
