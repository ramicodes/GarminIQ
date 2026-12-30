import { addDays, dateFromKey } from "@/lib/dates";
import { BASELINE_DAYS, fitBaseline, fromScale, toScale } from "@/lib/baseline";
import { GUIDE_SIGNALS, guideReading, trendShiftLimit, type GuideDay, type GuideKey } from "@/lib/guide";

/** Readings an experiment can be about. Steps are left out: they are something people do, not a response. */
export const MEASURES = ["sleepDurationMin", "sleepScore", "hrvMs", "restingHeartRateBpm", "stressAvg"] as const;
export type Measure = (typeof MEASURES)[number];
export const LENGTHS = [14, 28, 42] as const;
export type Hoped = "up" | "down";
export const NOTES = ["Ill", "Travelling", "Stressful day"] as const;
export const MAX_CHANGE_LENGTH = 80;
/** The oldest start a person can enter, so there is history to compare with. */
export const MAX_LOOK_BACK_DAYS = 365;

/** The stretch before the change that everything is compared with. */
export const BEFORE_DAYS = 28;
const MIN_BEFORE_READINGS = 14;
/** How far back the same comparison is repeated, one week apart. */
const PAST_DAYS = 730;
const PAST_STEP = 7;
/** With fewer past comparisons than this, they say too little to be used. */
export const MIN_PAST = 12;
/** A shift counts only when fewer than about one in ten past comparisons moved as far. */
const PAST_SHARE = 0.9;
const DAY_MS = 86_400_000;

export interface ExperimentPlan {
  measure: Measure;
  hoped: Hoped;
  startDate: string;
  days: number;
  stoppedOn: string | null;
}

export const minReadings = (days: number) => Math.max(10, Math.ceil(days / 2));
const daysBetween = (from: string, to: string) => Math.round((dateFromKey(to).getTime() - dateFromKey(from).getTime()) / DAY_MS);

/** Garmin files a night under the day it ends, so the first night after a change is the next day's. */
const readingDelay = (measure: GuideKey) => (measure === "stressAvg" || measure === "steps" ? 0 : 1);

export const lastDay = (plan: Pick<ExperimentPlan, "startDate" | "days">) => addDays(plan.startDate, plan.days - 1);
/** The first day on which the last reading is complete, so the answer does not change afterwards. */
export const answerDay = (plan: Pick<ExperimentPlan, "measure" | "startDate" | "days">) =>
  addDays(plan.startDate, plan.days + readingDelay(plan.measure));

export type Status = "running" | "answered" | "stopped";
export function statusOf(plan: ExperimentPlan, today: string): Status {
  return plan.stoppedOn ? "stopped" : today >= answerDay(plan) ? "answered" : "running";
}

export interface NewExperiment { change: string; measure: Measure; hoped: Hoped; days: number; startDate: string }

export function validateExperiment(input: unknown, today: string): { ok: true; value: NewExperiment } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  if (!input || typeof input !== "object") return fail("Enter a valid experiment.");
  const { change, measure, hoped, days, startDate } = input as Record<string, unknown>;
  const text = typeof change === "string" ? change.replace(/\s+/g, " ").trim() : "";
  if (!text) return fail("Say what you are changing.");
  if (text.length > MAX_CHANGE_LENGTH) return fail(`Keep the change under ${MAX_CHANGE_LENGTH} characters.`);
  const chosen = MEASURES.find((item) => item === measure);
  if (!chosen) return fail("Choose the reading you expect to move.");
  if (hoped !== "up" && hoped !== "down") return fail("Choose the direction you hope for.");
  const length = LENGTHS.find((item) => item === days);
  if (!length) return fail("Choose how long to run it.");
  if (typeof startDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)
    || Number.isNaN(dateFromKey(startDate).getTime()) || addDays(startDate, 0) !== startDate) return fail("Choose a valid start date.");
  if (startDate > today) return fail("The start date can't be in the future.");
  if (startDate < addDays(today, -MAX_LOOK_BACK_DAYS)) return fail("Choose a start date within the past year.");
  return { ok: true, value: { change: text, measure: chosen, hoped, days: length, startDate } };
}

type Values = ReadonlyArray<number | null>;
const known = (values: Values) => values.filter((value) => value !== null);
const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

interface Stretch { before: number; during: number; beforeReadings: number; duringReadings: number }

/** Averages of the four weeks before a day and of the stretch from it, or null with too few readings. */
function stretchAt(values: Values, at: number, days: number): Stretch | null {
  const before = known(values.slice(Math.max(0, at - BEFORE_DAYS), Math.max(0, at)));
  const during = known(values.slice(Math.max(0, at), Math.max(0, at + days)));
  if (before.length < MIN_BEFORE_READINGS || during.length < minReadings(days)) return null;
  return { before: mean(before), during: mean(during), beforeReadings: before.length, duringReadings: during.length };
}

/** The same comparison at earlier points, each ending before the change began. */
function pastStretches(values: Values, at: number, days: number): Stretch[] {
  const past: Stretch[] = [];
  for (let start = at - days; start >= BEFORE_DAYS && start >= at - PAST_DAYS; start -= PAST_STEP) {
    const stretch = stretchAt(values, start, days);
    if (stretch) past.push(stretch);
  }
  return past;
}

const shiftOf = ({ before, during }: Stretch, key: GuideKey) =>
  toScale(during, GUIDE_SIGNALS[key]) - toScale(before, GUIDE_SIGNALS[key]);

/**
 * How far the average has to move to stand out, on the comparison scale. It has to clear both the
 * statistical limit used elsewhere in the app and nine in ten of the person's own past shifts.
 */
function neededShift(values: Values, at: number, key: GuideKey, past: readonly Stretch[], beforeReadings: number, duringReadings: number): number | null {
  const usual = fitBaseline(known(values.slice(Math.max(0, at - BASELINE_DAYS), Math.max(0, at))), GUIDE_SIGNALS[key]);
  if (!usual) return null;
  const limit = trendShiftLimit(duringReadings, beforeReadings) * usual.spread;
  if (past.length < MIN_PAST) return limit;
  const sizes = past.map((stretch) => Math.abs(shiftOf(stretch, key))).sort((a, b) => a - b);
  return Math.max(limit, sizes[Math.ceil(sizes.length * PAST_SHARE) - 1]);
}

const valuesOf = (days: readonly GuideDay[], key: GuideKey) => days.map((day) => guideReading(day, key));

/** About how much each reading must move for an experiment starting on a day, in its own unit. Null without enough history. */
export function neededChange(days: readonly GuideDay[], measure: Measure, length: number, startDate: string): number | null {
  if (!days.length) return null;
  const values = valuesOf(days, measure);
  const at = daysBetween(days[0].date, startDate) + readingDelay(measure);
  const before = known(values.slice(Math.max(0, at - BEFORE_DAYS), Math.max(0, at)));
  if (before.length < MIN_BEFORE_READINGS) return null;
  const needed = neededShift(values, at, measure, pastStretches(values, at, length), before.length, length);
  if (needed === null) return null;
  const level = mean(before);
  return fromScale(toScale(level, GUIDE_SIGNALS[measure]) + needed, GUIDE_SIGNALS[measure]) - level;
}

export type Direction = "up" | "down" | "none";
export interface OtherChange { key: GuideKey; before: number; during: number; direction: Direction | null }

export interface Answer {
  /** "few" means there are too few readings to judge. */
  direction: Direction | "few";
  /** First day of the readings below, which hold the four weeks before and then the experiment. */
  firstDay: string;
  values: Array<number | null>;
  before: number | null;
  during: number | null;
  readings: { before: number; during: number; needed: number };
  /** Every past shift, in the reading's own unit. */
  past: number[];
  /** How many of them were at least as large as this one. */
  asLarge: number;
  others: OtherChange[];
  /** Training minutes a week. */
  training: { before: number; during: number } | null;
}

function judge(values: Values, at: number, days: number, key: GuideKey) {
  const past = pastStretches(values, at, days);
  const stretch = stretchAt(values, at, days);
  const needed = stretch && neededShift(values, at, key, past, stretch.beforeReadings, stretch.duringReadings);
  if (!stretch || needed === null) return { past, stretch, direction: null };
  const shift = shiftOf(stretch, key);
  const direction: Direction = shift >= needed ? "up" : shift <= -needed ? "down" : "none";
  return { past, stretch, direction };
}

/** The result of a finished experiment. Lists of days must be consecutive, oldest first. */
export function answerExperiment(days: readonly GuideDay[], training: ReadonlyMap<string, number>, plan: ExperimentPlan): Answer {
  const { measure, startDate, days: length } = plan;
  const start = days.length ? daysBetween(days[0].date, startDate) : 0;
  const values = valuesOf(days, measure);
  const at = start + readingDelay(measure);
  const { past, stretch, direction } = judge(values, at, length, measure);
  const shown = Array.from({ length: BEFORE_DAYS + length }, (_, index) => values[at - BEFORE_DAYS + index] ?? null);
  const [before, during] = [known(shown.slice(0, BEFORE_DAYS)), known(shown.slice(BEFORE_DAYS))];

  const others = ([...MEASURES, "steps"] as const).filter((key) => key !== measure).flatMap((key): OtherChange[] => {
    const other = judge(valuesOf(days, key), start + readingDelay(key), length, key);
    return other.stretch ? [{ key, before: other.stretch.before, during: other.stretch.during, direction: other.direction }] : [];
  });
  const minutes = (from: string, count: number) =>
    Array.from({ length: count }, (_, index) => training.get(addDays(from, index)) ?? 0).reduce((sum, value) => sum + value, 0) / (count / 7);
  const trained = { before: minutes(addDays(startDate, -BEFORE_DAYS), BEFORE_DAYS), during: minutes(startDate, length) };
  const size = stretch ? Math.abs(shiftOf(stretch, measure)) : Infinity;
  return {
    direction: direction ?? "few",
    firstDay: addDays(startDate, readingDelay(measure) - BEFORE_DAYS),
    values: shown,
    before: before.length ? mean(before) : null,
    during: during.length ? mean(during) : null,
    readings: { before: before.length, during: during.length, needed: minReadings(length) },
    past: past.map((item) => Math.round((item.during - item.before) * 100) / 100),
    asLarge: past.filter((item) => Math.abs(shiftOf(item, measure)) >= size).length,
    others,
    training: trained.before || trained.during ? trained : null,
  };
}

const PHRASES: Record<Measure, { up: string; down: string; name: string }> = {
  sleepDurationMin: { up: "you slept longer", down: "you slept less", name: "time asleep" },
  sleepScore: { up: "your sleep score rose", down: "your sleep score fell", name: "sleep score" },
  hrvMs: { up: "your HRV rose", down: "your HRV fell", name: "HRV" },
  restingHeartRateBpm: { up: "your resting heart rate rose", down: "your resting heart rate fell", name: "resting heart rate" },
  stressAvg: { up: "your stress score rose", down: "your stress score fell", name: "stress score" },
};
export const measureName = (measure: Measure) => PHRASES[measure].name;

export function headline(measure: Measure, hoped: Hoped, direction: Answer["direction"]): string {
  if (direction === "few") return "Too few readings to say.";
  if (direction === "none") return `No clear change in your ${PHRASES[measure].name}.`;
  return direction === hoped ? `Yes, ${PHRASES[measure][direction]}.` : `It went the other way: ${PHRASES[measure][direction]}.`;
}

/** An average or a shift in the reading's own unit. Averages move by less than a whole beat or point, so they keep one decimal. */
export function formatAverage(value: number, key: GuideKey): string {
  if (key === "sleepDurationMin") return `${Math.floor(Math.round(value) / 60)}h ${String(Math.round(value) % 60).padStart(2, "0")}m`;
  if (key === "steps") return Math.round(value).toLocaleString("en");
  return `${value.toFixed(1)}${UNITS[key] ? ` ${UNITS[key]}` : ""}`;
}
const UNITS: Partial<Record<GuideKey, string>> = { hrvMs: "ms", restingHeartRateBpm: "bpm" };

/** A size of change, without its sign: "46 minutes", "3.2 ms", "4.1 points". */
export function formatShift(value: number, measure: Measure): string {
  const size = Math.abs(value);
  if (measure === "sleepDurationMin") return `${Math.round(size)} ${Math.round(size) === 1 ? "minute" : "minutes"}`;
  return `${size.toFixed(1)} ${UNITS[measure] ?? "points"}`;
}
