/** Marks activities that came through Google Health, whose ids are not Garmin's. */
export const GOOGLE_HEALTH_ACTIVITY = "google-health:";

export interface HealthActivity {
  garminActivityId: string;
  activityType: string;
  startedAt: Date;
  durationSeconds: number;
  distanceMeters: number | null;
  calories: number | null;
  averageHeartRateBpm: number | null;
}
export interface HealthDay {
  restingHeartRateBpm?: number;
  sleepDurationMin?: number;
  steps?: number;
}

interface StepRecord { date: string; start: number; end: number; count: number }

type Json = Record<string, unknown>;
const object = (value: unknown): Json => (value && typeof value === "object" && !Array.isArray(value) ? value as Json : {});
const text = (value: unknown) => (typeof value === "string" ? value : "");

/** Google writes whole numbers as text and durations as "1800s". */
function number(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" && /^-?\d+(\.\d+)?s?$/.test(value) ? parseFloat(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}
const positive = (value: unknown) => {
  const parsed = number(value);
  return parsed !== null && parsed > 0 ? parsed : null;
};
const rounded = (value: number | null) => (value === null ? null : Math.round(value));
const instant = (value: unknown) => {
  const date = new Date(text(value));
  return Number.isFinite(date.getTime()) ? date : null;
};

function civilDay(value: unknown): string | null {
  const { year, month, day } = object(value);
  if (typeof year !== "number" || typeof month !== "number" || typeof day !== "number") return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Google Health mixes what the watch, the phone and other apps recorded. Only Garmin's readings are kept:
 * adding the others would count the same steps two or three times.
 */
function fromGarmin(point: Json) {
  return /garmin/i.test(text(object(object(point.dataSource).application).packageName));
}

const TYPE_NAMES: Record<string, string> = {
  RUNNING_TREADMILL: "Treadmill Running", BIKING: "Cycling", BIKING_STATIONARY: "Indoor Cycling",
  SWIMMING_POOL: "Lap Swimming", SWIMMING_OPEN_WATER: "Open Water Swimming",
};
function activityType(exercise: Json) {
  const type = text(exercise.exerciseType);
  if (type && !/UNSPECIFIED|^OTHER|^WORKOUT$/.test(type)) {
    return TYPE_NAMES[type] ?? type.toLowerCase().replace(/_+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
  return text(exercise.displayName).trim().slice(0, 80) || "Workout";
}

/** Turns Google's pages into the days and activities the app stores. Anything unreadable is left out, never guessed. */
export class HealthReadings {
  readonly days = new Map<string, HealthDay>();
  readonly activities = new Map<string, HealthActivity>();
  /** Readings seen from any app, to tell "nothing there" from "nothing from Garmin". */
  seen = 0;

  private readonly steps: StepRecord[] = [];

  private garmin(points: unknown[]) {
    this.seen += points.length;
    return points.map(object).filter(fromGarmin);
  }

  private day(date: string) {
    const day = this.days.get(date) ?? {};
    this.days.set(date, day);
    return day;
  }

  /** A night belongs to the day it ends, as in Garmin. With several that day, the longest is the night; naps never count. */
  addSleep = (points: unknown[]) => {
    for (const point of this.garmin(points)) {
      const sleep = object(point.sleep);
      const interval = object(sleep.interval);
      const end = instant(interval.endTime);
      const minutes = positive(object(sleep.summary).minutesAsleep);
      if (!end || minutes === null || object(sleep.metadata).nap === true) continue;
      const date = new Date(end.getTime() + (number(interval.endUtcOffset) ?? 0) * 1000).toISOString().slice(0, 10);
      const day = this.day(date);
      day.sleepDurationMin = Math.max(day.sleepDurationMin ?? 0, Math.round(minutes));
    }
  };

  addRestingHeartRate = (points: unknown[]) => {
    for (const point of this.garmin(points)) {
      const reading = object(point.dailyRestingHeartRate);
      const date = civilDay(reading.date);
      const value = positive(reading.beatsPerMinute);
      if (date && value !== null) this.day(date).restingHeartRateBpm = Math.round(value);
    }
  };

  addSteps = (points: unknown[]) => {
    for (const point of this.garmin(points)) {
      const steps = object(point.steps);
      const interval = object(steps.interval);
      const date = civilDay(object(interval.civilStartTime).date);
      const [start, end] = [instant(interval.startTime), instant(interval.endTime)];
      const count = number(steps.count);
      if (!date || !start || !end || end < start || count === null || count < 0) continue;
      this.steps.push({ date, start: start.getTime(), end: end.getTime(), count });
    }
  };

  addExercise = (points: unknown[]) => {
    for (const point of this.garmin(points)) {
      const exercise = object(point.exercise);
      const interval = object(exercise.interval);
      const summary = object(exercise.metricsSummary);
      const [startedAt, endedAt] = [instant(interval.startTime), instant(interval.endTime)];
      const id = text(point.name).split("/").at(-1);
      const seconds = positive(exercise.activeDuration) ?? (startedAt && endedAt ? (endedAt.getTime() - startedAt.getTime()) / 1000 : 0);
      if (!id || !startedAt || seconds < 1) continue;
      const distance = positive(summary.distanceMillimeters);
      this.activities.set(id, {
        garminActivityId: GOOGLE_HEALTH_ACTIVITY + id,
        activityType: activityType(exercise),
        startedAt,
        durationSeconds: Math.round(seconds),
        distanceMeters: distance === null ? null : distance / 1000,
        calories: rounded(positive(summary.caloriesKcal)),
        averageHeartRateBpm: rounded(positive(summary.averageHeartRateBeatsPerMinute)),
      });
    }
  };

  /**
   * Call once every page is in. Two phones, or a day total beside its minutes, can report the same time twice.
   * Steps are added up from records that don't overlap, the finest first, and a workout is kept once.
   */
  finish() {
    let covered = -Infinity;
    for (const { date, start, end, count } of this.steps.sort((a, b) => a.end - b.end || b.start - a.start)) {
      if (start < covered) continue;
      // A record without length would otherwise let its own copy through.
      covered = Math.max(end, start + 1);
      const day = this.day(date);
      day.steps = (day.steps ?? 0) + Math.round(count);
    }
    this.steps.length = 0;

    const kept: HealthActivity[] = [];
    const longestFirst = [...this.activities].sort(([a, x], [b, y]) => y.durationSeconds - x.durationSeconds || (a < b ? -1 : 1));
    for (const [id, activity] of longestFirst) {
      if (kept.some((other) => sameTime(other, activity))) this.activities.delete(id);
      else kept.push(activity);
    }
  }
}

type Timed = Pick<HealthActivity, "startedAt" | "durationSeconds">;
/** Nobody does two workouts at once, so sharing more than half of the shorter one means it is the same one. */
function sameTime(a: Timed, b: Timed) {
  const [startA, startB] = [a.startedAt.getTime(), b.startedAt.getTime()];
  const shared = Math.min(startA + a.durationSeconds * 1000, startB + b.durationSeconds * 1000) - Math.max(startA, startB);
  return shared > Math.min(a.durationSeconds, b.durationSeconds) * 500;
}

/** The same session can come back under a new id after an edit; the copy no longer listed is the old one. */
export function replacedActivities(
  stored: ReadonlyArray<{ id: string; garminActivityId: string; startedAt: Date; durationSeconds: number }>,
  current: readonly HealthActivity[],
) {
  const listed = new Set(current.map(({ garminActivityId }) => garminActivityId));
  return stored
    .filter((copy) => !listed.has(copy.garminActivityId) && current.some((activity) =>
      Math.abs(activity.startedAt.getTime() - copy.startedAt.getTime()) < 120_000 || sameTime(activity, copy)))
    .map(({ id }) => id);
}

