import { BASELINE_DAYS, fitBaseline, SIGNALS, toScale, type Baseline, type Signal } from "@/lib/baseline";

/** One calendar day of every reading the guide explains. Lists must be consecutive days, oldest first. */
export interface GuideDay {
  date: string;
  hrvMs: number | null;
  restingHeartRateBpm: number | null;
  sleepScore: number | null;
  sleepDurationMin: number | null;
  steps: number | null;
  stressAvg: number | null;
  spo2Avg: number | null;
  bodyBattery: number | null;
}
export type GuideKey = Exclude<keyof GuideDay, "date">;

export const GUIDE_SIGNALS: Record<GuideKey, Signal> = {
  ...SIGNALS,
  // Zero steps means the watch was not worn, not a day without a single step.
  steps: { label: "Steps", plausible: [1, 100_000], direction: 1, minSpread: 1000 },
  stressAvg: { label: "Stress", plausible: [1, 100], direction: -1, minSpread: 3 },
  spo2Avg: { label: "Blood oxygen", plausible: [70, 100], direction: 1, minSpread: 1 },
  bodyBattery: { label: "Body Battery", plausible: [1, 100], direction: 1, minSpread: 5 },
};

const WEEK_DAYS = 7;
export const MIN_WEEK_READINGS = 4;
export const TREND_DAYS = 28;
const MIN_TREND_READINGS = 14;
export const CHART_WEEKS = 26;
const MIN_CHART_READINGS = 3;
/**
 * How alike two days are on average (their correlation) within one week and within four weeks.
 * Rounded up from one person's measured readings, so these are assumptions for anyone else.
 */
const WEEK_SIMILARITY = 0.15;
const MONTH_SIMILARITY = 0.07;
/** Ordinary variation stays within this many standard errors about 19 times in 20. */
const STANDARD_ERRORS = 1.96;

/** Variance of an average of similar days, in squared spreads: similar days tell less than separate ones. */
const averageVariance = (readings: number, similarity: number) => (1 + (readings - 1) * similarity) / readings;

/** How far, in spreads, a week's average must be from the usual level to count as a change. Fewer readings need more. */
export function weekShiftLimit(readings: number, usualReadings: number): number {
  return STANDARD_ERRORS * Math.sqrt(averageVariance(readings, WEEK_SIMILARITY) + 1 / usualReadings);
}

/** The same for two longer stretches compared with each other. */
export function trendShiftLimit(recent: number, earlier: number): number {
  return STANDARD_ERRORS * Math.sqrt(averageVariance(recent, MONTH_SIMILARITY) + averageVariance(earlier, MONTH_SIMILARITY));
}

/** These add up during the day, so today's value is not finished yet. */
const DAYTIME: ReadonlySet<GuideKey> = new Set(["steps", "stressAvg"]);
/** Garmin sends the value at the time of the sync, so days cannot be compared with each other. */
const NOT_COMPARABLE: ReadonlySet<GuideKey> = new Set(["bodyBattery"]);

export type Shift = "higher" | "lower" | "usual";
export interface Average { value: number; readings: number }

export interface SignalContext {
  key: GuideKey;
  /** Newest reading of the past week. */
  latest: { value: number; date: string } | null;
  /** Average of the past 7 days; null below four readings. */
  week: Average | null;
  /** Usual level over the 60 days before that week. */
  usual: Baseline | null;
  comparison: Shift | null;
  /** The past 28 days against the 28 before them. */
  trend: { recent: Average; earlier: Average; change: Shift } | null;
  /** The same 28 days one year earlier. */
  yearAgo: Average | null;
  /** Weekly averages, oldest first. */
  weeks: Array<number | null>;
  comparable: boolean;
}

export function guideReading(day: GuideDay, key: GuideKey): number | null {
  const value = day[key];
  const [min, max] = GUIDE_SIGNALS[key].plausible;
  return value !== null && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

/** Readings from index `from` up to but not including `to`. */
export function readingsBetween(days: readonly GuideDay[], from: number, to: number, key: GuideKey): number[] {
  return days.slice(Math.max(0, from), Math.max(0, to)).flatMap((day) => guideReading(day, key) ?? []);
}

export function averageOf(values: readonly number[], minimum: number): Average | null {
  if (values.length < minimum || !values.length) return null;
  return { value: values.reduce((sum, value) => sum + value, 0) / values.length, readings: values.length };
}

const toShift = (distance: number, limit: number): Shift =>
  distance >= limit ? "higher" : distance <= -limit ? "lower" : "usual";

export function compareAverage(average: Average, usual: Baseline, key: GuideKey): Shift {
  const distance = (toScale(average.value, GUIDE_SIGNALS[key]) - usual.scaledCenter) / usual.spread;
  return toShift(distance, weekShiftLimit(average.readings, usual.readings));
}

/** Whether a shift is in the direction usually read as better recovery. */
export function isFavourable(shift: Shift, key: GuideKey): boolean | null {
  return shift === "usual" ? null : (shift === "higher") === (GUIDE_SIGNALS[key].direction === 1);
}

export function describeSignal(days: readonly GuideDay[], key: GuideKey): SignalContext {
  const end = days.length - (DAYTIME.has(key) ? 1 : 0);
  const between = (from: number, to: number) => readingsBetween(days, from, to, key);
  const newest = days.slice(Math.max(0, end - WEEK_DAYS), Math.max(0, end)).findLast((day) => guideReading(day, key) !== null);
  const latest = newest ? { value: guideReading(newest, key)!, date: newest.date } : null;
  if (NOT_COMPARABLE.has(key)) {
    return { key, latest, week: null, usual: null, comparison: null, trend: null, yearAgo: null, weeks: [], comparable: false };
  }

  const week = averageOf(between(end - WEEK_DAYS, end), MIN_WEEK_READINGS);
  const usual = fitBaseline(between(end - WEEK_DAYS - BASELINE_DAYS, end - WEEK_DAYS), GUIDE_SIGNALS[key]);
  const recent = averageOf(between(end - TREND_DAYS, end), MIN_TREND_READINGS);
  const earlier = averageOf(between(end - 2 * TREND_DAYS, end - TREND_DAYS), MIN_TREND_READINGS);
  let trend: SignalContext["trend"] = null;
  if (recent && earlier && usual) {
    const signal = GUIDE_SIGNALS[key];
    const distance = (toScale(recent.value, signal) - toScale(earlier.value, signal)) / usual.spread;
    trend = {
      recent,
      earlier,
      change: toShift(distance, trendShiftLimit(recent.readings, earlier.readings)),
    };
  }
  return {
    key,
    latest,
    week,
    usual,
    comparison: week && usual ? compareAverage(week, usual, key) : null,
    trend,
    yearAgo: averageOf(between(end - 365 - TREND_DAYS, end - 365), MIN_TREND_READINGS),
    weeks: Array.from({ length: CHART_WEEKS }, (_, index) => {
      const to = end - (CHART_WEEKS - 1 - index) * WEEK_DAYS;
      return averageOf(between(to - WEEK_DAYS, to), MIN_CHART_READINGS)?.value ?? null;
    }),
    comparable: true,
  };
}

export function formatGuideValue(value: number, key: GuideKey): string {
  if (key === "hrvMs") return `${Math.round(value)} ms`;
  if (key === "restingHeartRateBpm") return `${Math.round(value)} bpm`;
  if (key === "steps") return Math.round(value).toLocaleString("en");
  if (key === "spo2Avg") return `${value.toFixed(1)}%`;
  if (key !== "sleepDurationMin") return `${Math.round(value)}`;
  const minutes = Math.round(value);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** The usual range, kept within values the reading can take. */
export function formatUsualRange(usual: Baseline, key: GuideKey): string {
  const [min, max] = GUIDE_SIGNALS[key].plausible;
  return `${formatGuideValue(Math.max(min, usual.low), key)} to ${formatGuideValue(Math.min(max, usual.high), key)}`;
}

/** Sections of the guide, used as link targets. */
export const GUIDE_SECTION: Record<GuideKey, string> = {
  hrvMs: "hrv",
  restingHeartRateBpm: "resting-heart-rate",
  sleepScore: "sleep",
  sleepDurationMin: "sleep",
  steps: "activity",
  stressAvg: "stress",
  spo2Avg: "blood-oxygen",
  bodyBattery: "body-battery",
};
export const guideLink = (key: GuideKey) => `/dashboard/metrics#${GUIDE_SECTION[key]}`;
export const READ_TOGETHER_LINK = "/dashboard/metrics#reading-together";
