import { BASELINE_DAYS, fitBaseline, type Baseline } from "@/lib/baseline";
import { addDays, dateFromKey } from "@/lib/dates";
import {
  averageOf,
  compareAverage,
  GUIDE_SIGNALS,
  guideReading,
  isFavourable,
  MIN_WEEK_READINGS,
  readingsBetween,
  type Average,
  type GuideDay,
  type GuideKey,
  type Shift,
} from "@/lib/guide";
import { minimumSleepMinutes } from "@/lib/profile";

const WEEK_DAYS = 7;
export const TRAINING_WEEKS = 8;
const MIN_TRAINING_WEEKS = 4;
/** Days of history a summary needs: the week, and the longer of the two comparisons before it. */
export const SUMMARY_DAYS = WEEK_DAYS + Math.max(BASELINE_DAYS, TRAINING_WEEKS * WEEK_DAYS);
/** Weekly training varies a lot, so only a clear difference is called one. */
const MORE_TRAINING = 1.3;
const LESS_TRAINING = 0.7;

export const WEEKLY_SIGNALS = ["hrvMs", "restingHeartRateBpm", "sleepDurationMin", "sleepScore", "steps"] as const satisfies readonly GuideKey[];
const STRENGTH = /strength|weight|resistance/i;

export interface WeekActivity {
  /** Local calendar day. */
  date: string;
  type: string;
  minutes: number;
}

export interface WeekSignal {
  key: GuideKey;
  average: Average | null;
  usual: Baseline | null;
  shift: Shift | null;
}

export type Outlook = "not-enough-data" | "below" | "above" | "one-below" | "mixed" | "usual";

export interface WeeklySummary {
  start: string;
  end: string;
  outlook: Outlook;
  signals: WeekSignal[];
  training: {
    minutes: number;
    sessions: number;
    strengthDays: number;
    longest: WeekActivity | null;
    /** Average of the 8 weeks before; null when too few were recorded. */
    usualMinutes: number | null;
    change: "more" | "less" | "usual" | null;
  };
  /** Nights shorter than the public guideline for the person's age; null without an age or readings. */
  shortNights: { nights: number; of: number; minimumMinutes: number } | null;
}

/** Monday of the week that contains a day. */
export function mondayOf(day: string): string {
  return addDays(day, -((dateFromKey(day).getUTCDay() + 6) % 7));
}

/** Monday of the last week that has ended. */
export function lastFinishedWeek(today: string): string {
  return addDays(mondayOf(today), -7);
}

/** The Monday to show for a requested day: never an unfinished week, one before the data, or nonsense. */
export function chooseWeek(requested: unknown, today: string, oldestDay: string | null): string {
  const latest = lastFinishedWeek(today);
  if (typeof requested !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(requested)) return latest;
  const date = dateFromKey(requested);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== requested) return latest;
  const monday = mondayOf(requested);
  const oldest = oldestDay ? mondayOf(oldestDay) : latest;
  if (monday >= latest) return latest;
  return monday < oldest ? (oldest < latest ? oldest : latest) : monday;
}

function outlookOf(signals: readonly WeekSignal[]): Outlook {
  const reading = (key: GuideKey) => {
    const shift = signals.find((signal) => signal.key === key)?.shift;
    return shift ? { favourable: isFavourable(shift, key) } : null;
  };
  // Time asleep and sleep score overlap, so together they count once, and the worse one decides.
  const sleep = [reading("sleepDurationMin"), reading("sleepScore")].filter((item) => item !== null);
  const recovery = [
    reading("hrvMs"),
    reading("restingHeartRateBpm"),
    sleep.find((item) => item.favourable === false) ?? sleep.find((item) => item.favourable) ?? sleep[0] ?? null,
  ].filter((item) => item !== null);
  if (recovery.length < 2) return "not-enough-data";
  const below = recovery.filter((item) => item.favourable === false).length;
  const above = recovery.filter((item) => item.favourable).length;
  if (below && above) return "mixed";
  if (below >= 2) return "below";
  if (above >= 2) return "above";
  return below ? "one-below" : "usual";
}

/** Summarizes the last 7 days in the list using the days before them. The same data always gives the same summary. */
export function summarizeWeek(
  days: readonly GuideDay[],
  activities: readonly WeekActivity[],
  ageYears: number | null,
): WeeklySummary {
  const from = days.length - WEEK_DAYS;
  const start = days[from].date;
  const end = days[days.length - 1].date;
  const signals = WEEKLY_SIGNALS.map((key): WeekSignal => {
    const average = averageOf(readingsBetween(days, from, days.length, key), MIN_WEEK_READINGS);
    const usual = fitBaseline(readingsBetween(days, from - BASELINE_DAYS, from, key), GUIDE_SIGNALS[key]);
    return { key, average, usual, shift: average && usual ? compareAverage(average.value, usual, key) : null };
  });

  const inWeek = activities.filter(({ date }) => date >= start && date <= end);
  const minutes = inWeek.reduce((sum, activity) => sum + activity.minutes, 0);
  const earlierWeeks = Array.from({ length: TRAINING_WEEKS }, (_, index) => {
    const weekFrom = from - (index + 1) * WEEK_DAYS;
    const weekDays = weekFrom >= 0 ? days.slice(weekFrom, weekFrom + WEEK_DAYS) : [];
    const trained = activities.filter(({ date }) => weekDays.length && date >= weekDays[0].date && date <= weekDays[WEEK_DAYS - 1].date);
    // A week without workouts counts as zero only when the watch was in use.
    const worn = weekDays.filter((day) => guideReading(day, "steps") !== null || guideReading(day, "restingHeartRateBpm") !== null).length;
    return trained.length || worn >= MIN_WEEK_READINGS ? trained.reduce((sum, activity) => sum + activity.minutes, 0) : null;
  }).filter((total) => total !== null);
  const usualMinutes = earlierWeeks.length >= MIN_TRAINING_WEEKS
    ? earlierWeeks.reduce((sum, total) => sum + total, 0) / earlierWeeks.length
    : null;

  const nights = readingsBetween(days, from, days.length, "sleepDurationMin");
  const minimumMinutes = minimumSleepMinutes(ageYears);
  return {
    start,
    end,
    outlook: outlookOf(signals),
    signals,
    training: {
      minutes,
      sessions: inWeek.length,
      strengthDays: new Set(inWeek.filter(({ type }) => STRENGTH.test(type)).map(({ date }) => date)).size,
      longest: inWeek.reduce<WeekActivity | null>((best, item) => (!best || item.minutes > best.minutes ? item : best), null),
      usualMinutes,
      change: usualMinutes === null ? null
        : usualMinutes < 1 ? (minutes >= 1 ? "more" : "usual")
          : minutes >= MORE_TRAINING * usualMinutes ? "more" : minutes <= LESS_TRAINING * usualMinutes ? "less" : "usual",
    },
    shortNights: minimumMinutes !== null && nights.length
      ? { nights: nights.filter((value) => value < minimumMinutes).length, of: nights.length, minimumMinutes }
      : null,
  };
}
