import { BASELINE_DAYS, fitBaseline, MIN_BASELINE_READINGS } from "@/lib/baseline";
import { addDays } from "@/lib/dates";
import { averageOf, GUIDE_SIGNALS, guideReading, MIN_WEEK_READINGS, type GuideDay, type GuideKey } from "@/lib/guide";

/** Body Battery is missing on purpose: Garmin sends its value at the time of the sync, so days cannot be compared. */
export const TREND_KEYS = ["hrvMs", "restingHeartRateBpm", "sleepDurationMin", "sleepScore", "steps", "stressAvg"] as const satisfies readonly GuideKey[];
export type TrendKey = (typeof TREND_KEYS)[number];

export type Readings = ReadonlyArray<number | null>;

export interface TrendData {
  /** First calendar day; every list has one entry per day from here. */
  start: string;
  series: Record<TrendKey, Readings>;
  trainingMinutes: Array<number | null>;
}

const round = (value: number) => Math.round(value * 10) / 10;

const usualRanges = new WeakMap<Readings, Map<number, [number, number] | null>>();

/**
 * The usual range on one day, from the 60 days before it. Worked out only for the days on screen
 * and then remembered, because a full history holds tens of thousands of them.
 */
export function usualAt(values: Readings, key: TrendKey, index: number): [number, number] | null {
  let ranges = usualRanges.get(values);
  if (!ranges) usualRanges.set(values, ranges = new Map());
  let range = ranges.get(index);
  if (range === undefined) {
    const signal = GUIDE_SIGNALS[key];
    const before = known(values.slice(Math.max(0, index - BASELINE_DAYS), Math.max(0, index)));
    const usual = before.length < MIN_BASELINE_READINGS ? null : fitBaseline(before, signal);
    range = usual && [round(Math.max(signal.plausible[0], usual.low)), round(Math.min(signal.plausible[1], usual.high))];
    ranges.set(index, range);
  }
  return range;
}

export function buildTrendData(days: readonly GuideDay[], trainingByDay: ReadonlyMap<string, number>): TrendData {
  const series = Object.fromEntries(TREND_KEYS.map((key) => [key, days.map((day) => guideReading(day, key))])) as unknown as Record<TrendKey, Readings>;
  return {
    start: days[0].date,
    series,
    // Zero on a recorded day without workouts; null when nothing was recorded.
    trainingMinutes: days.map((day) => trainingByDay.get(day.date)
      ?? (TREND_KEYS.some((key) => day[key] !== null) ? 0 : null)),
  };
}

export interface TrendPoint {
  /** First and last day this point covers. */
  from: string;
  to: string;
  value: number | null;
  average: number | null;
  band: [number, number] | null;
  trainingMinutes: number | null;
}

/** Longer windows are drawn as weekly averages, because thousands of daily dots cannot be read. */
export const MAX_DAILY_POINTS = 370;
const MIN_BUCKET_READINGS = 3;
const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const known = (values: ReadonlyArray<number | null>) => values.filter((value) => value !== null);

/** Points for the days from index `from` to `to`, both included. A point without enough readings stays empty. */
export function trendPoints(data: TrendData, key: TrendKey, from: number, to: number): TrendPoint[] {
  const values = data.series[key];
  const weekly = to - from + 1 > MAX_DAILY_POINTS;
  const points: TrendPoint[] = [];
  const step = weekly ? 7 : 1;
  // Weeks are counted back from the newest day, so the last point is always a full one.
  const first = weekly ? from + ((to - from + 1) % 7) : from;
  for (let index = first; index <= to; index += step) {
    const end = index + step - 1;
    const readings = known(values.slice(index, end + 1));
    const ranges = Array.from({ length: step }, (_, day) => usualAt(values, key, index + day)).filter((range) => range !== null);
    const training = known(data.trainingMinutes.slice(index, end + 1));
    const rolling = weekly ? null : averageOf(known(values.slice(Math.max(0, index - 6), index + 1)), MIN_WEEK_READINGS);
    const value = readings.length >= (weekly ? MIN_BUCKET_READINGS : 1) ? mean(readings) : null;
    points.push({
      from: addDays(data.start, index),
      to: addDays(data.start, end),
      value,
      // A day without a reading breaks the line instead of being drawn through.
      average: weekly ? value : value === null ? null : rolling?.value ?? null,
      band: ranges.length ? [mean(ranges.map(([low]) => low)), mean(ranges.map(([, high]) => high))] : null,
      trainingMinutes: training.length ? training.reduce((sum, item) => sum + item, 0) : null,
    });
  }
  return points;
}

export interface PeriodComparison {
  average: number | null;
  recorded: number;
  days: number;
  /** Average of the same number of days just before; null when too few were recorded in either. */
  previous: number | null;
}

/** Both periods need readings on at least this share of their days before they are compared. */
const MIN_COVERAGE = 0.5;

export function comparePeriods(data: TrendData, key: TrendKey, from: number, to: number): PeriodComparison {
  const values = data.series[key];
  const days = to - from + 1;
  const current = known(values.slice(from, to + 1));
  const before = from - days >= 0 ? known(values.slice(from - days, from)) : [];
  const enough = current.length >= days * MIN_COVERAGE && before.length >= days * MIN_COVERAGE;
  return {
    average: current.length ? mean(current) : null,
    recorded: current.length,
    days,
    previous: enough && before.length ? mean(before) : null,
  };
}

export const TREND_RANGES = [
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
  { days: Infinity, label: "All" },
] as const;

/** Reads the range from the page address; anything unknown means 90 days. */
export function trendRange(value: unknown): number {
  return value === "all" ? Infinity : TREND_RANGES.find(({ days }) => String(days) === value)?.days ?? 90;
}
