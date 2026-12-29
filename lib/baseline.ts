/** One calendar day of readings. Lists of these must be consecutive days, oldest first. */
export interface DayRecord {
  date: string;
  hrvMs: number | null;
  restingHeartRateBpm: number | null;
  sleepScore: number | null;
  sleepDurationMin: number | null;
  /** Zero on a recorded day without workouts; null when nothing was recorded. */
  trainingMinutes: number | null;
}

export type SignalKey = "hrvMs" | "restingHeartRateBpm" | "sleepScore" | "sleepDurationMin";

export interface Signal {
  label: string;
  /** Readings outside these limits are treated as sensor faults and ignored. */
  plausible: readonly [number, number];
  /** 1 when a higher reading is favourable, -1 when a lower one is. */
  direction: 1 | -1;
  /** Smallest spread assumed, so a very steady history does not make tiny changes look large. */
  minSpread: number;
  /** HRV varies in proportion to its level, so it is compared on a log scale. */
  log?: boolean;
}

export const SIGNALS: Record<SignalKey, Signal> = {
  hrvMs: { label: "HRV", plausible: [5, 250], direction: 1, minSpread: 0.05, log: true },
  restingHeartRateBpm: { label: "Resting heart rate", plausible: [25, 120], direction: -1, minSpread: 1.5 },
  sleepScore: { label: "Sleep score", plausible: [1, 100], direction: 1, minSpread: 4 },
  sleepDurationMin: { label: "Time asleep", plausible: [30, 960], direction: 1, minSpread: 20 },
};

export const BASELINE_DAYS = 60;
export const MIN_BASELINE_READINGS = 21;
/** For roughly bell-shaped readings, about 87% of days fall this close to the middle. */
export const RANGE_SPREADS = 1.5;
/** Scales the median absolute deviation to match a standard deviation. */
const MAD_SCALE = 1.4826;
/** Readings further than this from the median are left out of the baseline. */
const OUTLIER_SPREADS = 3.5;

export interface Baseline {
  center: number;
  low: number;
  high: number;
  /** Number of readings behind the baseline, without outliers. */
  readings: number;
  /** Middle and spread on the scale used for comparison. */
  scaledCenter: number;
  spread: number;
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function plausibleReading(day: DayRecord, key: SignalKey): number | null {
  const value = day[key];
  const [min, max] = SIGNALS[key].plausible;
  return value !== null && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

export const toScale = (value: number, signal: Signal) => (signal.log ? Math.log(value) : value);
export const fromScale = (value: number, signal: Signal) => (signal.log ? Math.exp(value) : value);

export function countReadings(days: readonly DayRecord[], end: number, key: SignalKey): number {
  return days.slice(Math.max(0, end - BASELINE_DAYS), Math.max(0, end))
    .filter((day) => plausibleReading(day, key) !== null).length;
}

/**
 * The usual level behind a list of plausible readings, or null when there are too few.
 * Outliers are found with medians, which faulty readings barely move, and then left out. The
 * remaining readings are averaged because medians of whole numbers understate the spread.
 */
export function fitBaseline(readings: readonly number[], signal: Signal): Baseline | null {
  const values = readings.map((value) => toScale(value, signal));
  if (values.length < MIN_BASELINE_READINGS) return null;
  const middle = median(values);
  const limit = OUTLIER_SPREADS * Math.max(
    signal.minSpread,
    MAD_SCALE * median(values.map((value) => Math.abs(value - middle))),
  );
  const kept = values.filter((value) => Math.abs(value - middle) <= limit);
  const scaledCenter = kept.reduce((sum, value) => sum + value, 0) / kept.length;
  const variance = kept.reduce((sum, value) => sum + (value - scaledCenter) ** 2, 0) / (kept.length - 1);
  const spread = Math.max(signal.minSpread, Math.sqrt(variance));
  return {
    center: fromScale(scaledCenter, signal),
    low: fromScale(scaledCenter - RANGE_SPREADS * spread, signal),
    high: fromScale(scaledCenter + RANGE_SPREADS * spread, signal),
    readings: kept.length,
    scaledCenter,
    spread,
  };
}

/** The person's usual level over the 60 days before index `end`, which is itself excluded. */
export function baselineBefore(days: readonly DayRecord[], end: number, key: SignalKey): Baseline | null {
  const readings = days.slice(Math.max(0, end - BASELINE_DAYS), Math.max(0, end))
    .flatMap((day) => plausibleReading(day, key) ?? []);
  return fitBaseline(readings, SIGNALS[key]);
}

/** Distance from the usual level in spreads; positive is favourable. */
export function favourableDeviation(value: number, baseline: Baseline, key: SignalKey): number {
  return (SIGNALS[key].direction * (toScale(value, SIGNALS[key]) - baseline.scaledCenter)) / baseline.spread;
}

export function formatReading(value: number, key: SignalKey): string {
  if (key === "hrvMs") return `${Math.round(value)} ms`;
  if (key === "restingHeartRateBpm") return `${Math.round(value)} bpm`;
  if (key === "sleepScore") return `${Math.round(value)}`;
  const minutes = Math.round(value);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}
