import { addDays } from "@/lib/dates";
import { median } from "@/lib/baseline";
import { mondayOf } from "@/lib/weekly";

export const SPORTS = ["run", "swim", "ride", "strength", "walk", "other"] as const;
export type Sport = (typeof SPORTS)[number];
export const SPORT_LABEL: Record<Sport, string> = { run: "Running", ride: "Cycling", swim: "Swimming", strength: "Strength", walk: "Walking", other: "Other" };

/** Garmin has dozens of activity types; charts show the six families they belong to. */
export function sportOf(type: string): Sport {
  if (/\brun|treadmill/i.test(type)) return "run";
  if (/cycl|bik(e|ing)|bmx|spin/i.test(type)) return "ride";
  if (/swim/i.test(type)) return "swim";
  if (/strength|weight|resistance/i.test(type)) return "strength";
  if (/walk|hik/i.test(type)) return "walk";
  return "other";
}

export interface Session {
  id: string;
  /** Local calendar day and time of the start. */
  day: string;
  time: string;
  type: string;
  sport: Sport;
  minutes: number;
  km: number | null;
  heartRate: number | null;
  maxHeartRate: number | null;
  climb: number | null;
  calories: number | null;
}

/** Sessions as short rows, because field names repeated thousands of times made up most of the page. */
export interface PackedSessions {
  types: string[];
  rows: Array<[day: string, time: string, type: number, minutes: number, km: number | null, heartRate: number | null, maxHeartRate: number | null, climb: number | null, calories: number | null]>;
}

export function packSessions(activities: ReadonlyArray<Omit<Session, "id" | "sport">>): PackedSessions {
  const types = [...new Set(activities.map(({ type }) => type))];
  const places = new Map(types.map((type, index) => [type, index]));
  return {
    types,
    rows: activities.map(({ day, time, type, minutes, km, heartRate, maxHeartRate, climb, calories }) =>
      [day, time, places.get(type)!, minutes, km, heartRate, maxHeartRate, climb, calories]),
  };
}

export function unpackSessions({ types, rows }: PackedSessions): Session[] {
  const sports = types.map(sportOf);
  return rows.map(([day, time, type, minutes, km, heartRate, maxHeartRate, climb, calories], index) => ({
    id: String(index), day, time, type: types[type], sport: sports[type], minutes, km, heartRate, maxHeartRate, climb, calories,
  }));
}

/** Shorter recordings are usually started by accident, so the list folds them away. */
export const SHORT_SESSION_MIN = 5;

export interface TrainingBar { start: string; end: string; minutes: Record<Sport, number>; total: number; average: number | null }

const AVERAGE_WEEKS = 8;
const emptyMinutes = () => Object.fromEntries(SPORTS.map((sport) => [sport, 0])) as Record<Sport, number>;

/** Training per week, Monday to Sunday, with the average of the 8 weeks before each one. */
export function weeklyBars(sessions: readonly Session[], today: string, weeks: number, firstDay: string): TrainingBar[] {
  const thisWeek = mondayOf(today);
  const totals = new Map<string, Record<Sport, number>>();
  for (const session of sessions) {
    const week = mondayOf(session.day);
    const minutes = totals.get(week) ?? emptyMinutes();
    minutes[session.sport] += session.minutes;
    totals.set(week, minutes);
  }
  const sum = (week: string) => Object.values(totals.get(week) ?? {}).reduce((total, value) => total + value, 0);
  const oldest = mondayOf(firstDay);
  return Array.from({ length: weeks }, (_, index) => {
    const start = addDays(thisWeek, (index - weeks + 1) * 7);
    const earlier = Array.from({ length: AVERAGE_WEEKS }, (_, back) => addDays(start, -7 * (back + 1)));
    return {
      start,
      end: addDays(start, 6),
      minutes: totals.get(start) ?? emptyMinutes(),
      total: sum(start),
      average: earlier[AVERAGE_WEEKS - 1] >= oldest ? earlier.reduce((total, week) => total + sum(week), 0) / AVERAGE_WEEKS : null,
    };
  }).filter(({ end }) => end >= oldest);
}

/** Years of training read better by month. */
export function monthlyBars(sessions: readonly Session[], today: string, firstDay: string): TrainingBar[] {
  const bars: TrainingBar[] = [];
  for (let start = `${firstDay.slice(0, 7)}-01`; start <= today;) {
    const next = `${addDays(start, 31).slice(0, 7)}-01`;
    bars.push({ start, end: addDays(next, -1), minutes: emptyMinutes(), total: 0, average: null });
    start = next;
  }
  const byMonth = new Map(bars.map((bar) => [bar.start.slice(0, 7), bar]));
  for (const session of sessions) {
    const bar = byMonth.get(session.day.slice(0, 7));
    if (!bar) continue;
    bar.minutes[session.sport] += session.minutes;
    bar.total += session.minutes;
  }
  return bars;
}

export interface TrainingWeek { minutes: number; usual: number | null; change: "more" | "less" | "usual" | null }

/** The last 7 days against the average of the 8 weeks before them. The limits match the weekly summary. */
export function lastSevenDays(sessions: readonly Session[], today: string, firstDay: string): TrainingWeek {
  const start = addDays(today, -6);
  const earliest = addDays(start, -7 * AVERAGE_WEEKS);
  const total = (from: string, to: string) => sessions.reduce((sum, { day, minutes }) => (day >= from && day <= to ? sum + minutes : sum), 0);
  const minutes = total(start, today);
  if (firstDay > earliest) return { minutes, usual: null, change: null };
  const usual = total(earliest, addDays(start, -1)) / AVERAGE_WEEKS;
  if (usual < 1) return { minutes, usual, change: minutes >= 1 ? "more" : "usual" };
  return { minutes, usual, change: minutes >= 1.3 * usual ? "more" : minutes <= 0.7 * usual ? "less" : "usual" };
}

/** Minutes per kilometre. Garmin's duration can include short stops. */
export const paceOf = ({ minutes, km }: Session) => (km && km > 0 ? minutes / km : null);

export function formatPace(pace: number) {
  const seconds = Math.round(pace * 60);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} /km`;
}

export const RUN_DISTANCES = [
  { from: 3, to: 7, label: "3 to 7 km" },
  { from: 7, to: 12, label: "7 to 12 km" },
  { from: 12, to: 18, label: "12 to 18 km" },
  { from: 18, to: 45, label: "18 km and up" },
] as const;

/** Runs that can be compared: a known heart rate and a pace between a sprint and a walk. */
export function comparableRuns(sessions: readonly Session[], from: number, to: number) {
  return sessions.flatMap((session) => {
    const pace = paceOf(session);
    return session.sport === "run" && session.km! >= from && session.km! < to && session.heartRate && pace && pace >= 2.7 && pace <= 11
      ? [{ session, pace, heartRate: session.heartRate }]
      : [];
  });
}

export interface RunComparison { runs: number; pace: number; heartRate: number }
const COMPARE_DAYS = 90;
export const MIN_COMPARE_RUNS = 5;

/** The past 90 days against the same 90 days a year earlier, because heat raises heart rate. */
export function compareWithLastYear(runs: ReturnType<typeof comparableRuns>, today: string): { now: RunComparison; before: RunComparison } | null {
  const between = (end: string): RunComparison | null => {
    const start = addDays(end, 1 - COMPARE_DAYS);
    const chosen = runs.filter(({ session }) => session.day >= start && session.day <= end);
    return chosen.length < MIN_COMPARE_RUNS ? null
      : { runs: chosen.length, pace: median(chosen.map(({ pace }) => pace)), heartRate: median(chosen.map(({ heartRate }) => heartRate)) };
  };
  const now = between(today);
  const before = between(addDays(today, -365));
  return now && before ? { now, before } : null;
}

const SIMILAR = 0.2;
export const MIN_SIMILAR = 5;

/** Earlier and later sessions of the same sport and about the same length. */
export function similarSessions(session: Session, sessions: readonly Session[]): Session[] {
  const size = (item: Session) => (session.km ? item.km : item.minutes);
  const target = size(session)!;
  return sessions.filter((item) => {
    const value = size(item);
    return item.id !== session.id && item.sport === session.sport && value !== null && Math.abs(value - target) <= SIMILAR * target;
  });
}

/** Middle 80% of a list, used as the usual range of similar sessions. */
export function middleRange(values: readonly number[]): [number, number] | null {
  if (values.length < MIN_SIMILAR) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = (share: number) => {
    const position = share * (sorted.length - 1);
    const below = Math.floor(position);
    return sorted[below] + (position - below) * ((sorted[below + 1] ?? sorted[below]) - sorted[below]);
  };
  return [at(0.1), at(0.9)];
}
