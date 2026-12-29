import { median, plausibleReading, type DayRecord, type SignalKey } from "@/lib/baseline";

export const MIN_PAIRS = 60;
/** Each day is compared with the surrounding month, so slow or seasonal drift is not read as a link. */
const TREND_HALF_WINDOW = 14;
const MIN_TREND_READINGS = 10;
const MAX_LAG = 14;
/** 95% confidence shared across four tests (Bonferroni): two-sided 98.75%. */
const CRITICAL_Z = 2.498;

type Predictor = "trainingMinutes" | "sleepDurationMin";
interface Question {
  id: string;
  title: string;
  predictor: Predictor;
  outcome: Extract<SignalKey, "hrvMs" | "restingHeartRateBpm">;
  /** Garmin files a night under the day it ends, so training is compared with the next date. */
  lag: 0 | 1;
}

const QUESTIONS: readonly Question[] = [
  { id: "training-hrv", title: "Training and next-night HRV", predictor: "trainingMinutes", outcome: "hrvMs", lag: 1 },
  { id: "training-rhr", title: "Training and next-day resting heart rate", predictor: "trainingMinutes", outcome: "restingHeartRateBpm", lag: 1 },
  { id: "sleep-hrv", title: "Time asleep and HRV that night", predictor: "sleepDurationMin", outcome: "hrvMs", lag: 0 },
  { id: "sleep-rhr", title: "Time asleep and resting heart rate that day", predictor: "sleepDurationMin", outcome: "restingHeartRateBpm", lag: 0 },
];

export interface Relationship {
  id: string;
  title: string;
  predictor: Predictor;
  outcome: Question["outcome"];
  /** Days on which both readings exist. */
  pairs: number;
  verdict: "not-enough-data" | "no-clear-link" | "weak" | "moderate" | "strong";
  /** Spearman rank correlation, from -1 to 1. */
  correlation: number | null;
  interval: [number, number] | null;
  /** Typical outcome after the highest quarter of days minus the lowest quarter, in the outcome's unit. */
  difference: number | null;
  /** Typical outcome in the lowest quarter, middle half and highest quarter of days, against the month around each. */
  groups: [OutcomeGroup, OutcomeGroup, OutcomeGroup] | null;
}

export interface OutcomeGroup {
  value: number;
  days: number;
}

/** Removes the local month's typical level from each value. */
function withoutTrend(values: ReadonlyArray<number | null>): Array<number | null> {
  return values.map((value, index) => {
    if (value === null) return null;
    const nearby = values
      .slice(Math.max(0, index - TREND_HALF_WINDOW), index + TREND_HALF_WINDOW + 1)
      .filter((item): item is number => item !== null);
    return nearby.length < MIN_TREND_READINGS ? null : value - median(nearby);
  });
}

function ranks(values: readonly number[]): number[] {
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const result = new Array<number>(values.length);
  for (let start = 0; start < order.length;) {
    let end = start;
    while (end + 1 < order.length && order[end + 1].value === order[start].value) end += 1;
    for (let item = start; item <= end; item += 1) result[order[item].index] = (start + end) / 2 + 1;
    start = end + 1;
  }
  return result;
}

function pearson(x: readonly number[], y: readonly number[]): number | null {
  const meanX = x.reduce((sum, value) => sum + value, 0) / x.length;
  const meanY = y.reduce((sum, value) => sum + value, 0) / y.length;
  let covariance = 0;
  let varianceX = 0;
  let varianceY = 0;
  x.forEach((value, index) => {
    covariance += (value - meanX) * (y[index] - meanY);
    varianceX += (value - meanX) ** 2;
    varianceY += (y[index] - meanY) ** 2;
  });
  return varianceX && varianceY ? covariance / Math.sqrt(varianceX * varianceY) : null;
}

/** Correlation of a series with itself `lag` calendar days later. */
function autocorrelation(positions: readonly number[], values: readonly number[], lag: number): number {
  const byPosition = new Map(positions.map((position, index) => [position, values[index]]));
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  let total = 0;
  let count = 0;
  positions.forEach((position, index) => {
    const later = byPosition.get(position + lag);
    if (later === undefined) return;
    total += (values[index] - mean) * (later - mean);
    count += 1;
  });
  return count && variance ? total / count / variance : 0;
}

/** Neighbouring days resemble each other, so they carry less evidence than the same number of separate ones. */
function effectivePairs(positions: readonly number[], x: readonly number[], y: readonly number[]): number {
  let inflation = 1;
  for (let lag = 1; lag <= MAX_LAG; lag += 1) {
    inflation += 2 * (1 - lag / x.length) * autocorrelation(positions, x, lag) * autocorrelation(positions, y, lag);
  }
  return Math.min(x.length, x.length / Math.max(inflation, 1));
}

function outcomeGroups(x: readonly number[], y: readonly number[]): Relationship["groups"] {
  const sorted = [...x].sort((a, b) => a - b);
  const lower = sorted[Math.floor((sorted.length - 1) * 0.25)];
  const upper = sorted[Math.ceil((sorted.length - 1) * 0.75)];
  if (lower === upper) return null;
  const group = (belongs: (value: number) => boolean): OutcomeGroup => {
    const values = y.filter((_, index) => belongs(x[index]));
    return { value: values.length ? median(values) : 0, days: values.length };
  };
  return [group((value) => value <= lower), group((value) => value > lower && value < upper), group((value) => value >= upper)];
}

function testQuestion(days: readonly DayRecord[], question: Question): Relationship {
  const { id, title, predictor, outcome, lag } = question;
  const predictorValues = withoutTrend(days.map((day) =>
    predictor === "trainingMinutes" ? day.trainingMinutes : plausibleReading(day, predictor)));
  const outcomeValues = withoutTrend(days.map((day) => plausibleReading(day, outcome)));
  const positions: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  for (let index = 0; index + lag < days.length; index += 1) {
    const before = predictorValues[index];
    const after = outcomeValues[index + lag];
    if (before === null || after === null) continue;
    positions.push(index);
    x.push(before);
    y.push(after);
  }

  const base = { id, title, predictor, outcome, pairs: x.length };
  const rankedX = ranks(x);
  const rankedY = ranks(y);
  const correlation = x.length < MIN_PAIRS ? null : pearson(rankedX, rankedY);
  const effective = correlation === null ? 0 : effectivePairs(positions, rankedX, rankedY);
  if (correlation === null || effective < 10) {
    return { ...base, verdict: "not-enough-data", correlation: null, interval: null, difference: null, groups: null };
  }
  // Fisher interval with the usual 1.06 variance factor for rank correlations.
  const center = Math.atanh(Math.max(-0.999, Math.min(0.999, correlation)));
  const margin = CRITICAL_Z * Math.sqrt(1.06 / (effective - 3));
  const interval: [number, number] = [Math.tanh(center - margin), Math.tanh(center + margin)];
  const clear = interval[0] > 0 || interval[1] < 0;
  const size = Math.abs(correlation);
  const groups = outcomeGroups(x, y);
  return {
    ...base,
    verdict: !clear ? "no-clear-link" : size >= 0.5 ? "strong" : size >= 0.3 ? "moderate" : "weak",
    correlation,
    interval,
    difference: groups && groups[2].value - groups[0].value,
    groups,
  };
}

export function testRelationships(days: readonly DayRecord[]): Relationship[] {
  return QUESTIONS.map((question) => testQuestion(days, question));
}
