import type { PrismaClient } from "@prisma/client";
import { addDays, dateFromKey, dateToKey, lastDays, localDateKey } from "@/lib/dates";
import { TREND_DAYS, type GuideDay } from "@/lib/guide";
import { SUMMARY_DAYS, summarizeWeek, type WeekActivity } from "@/lib/weekly";

/** Enough for the past year's comparison, plus today, which is left out for steps and stress. */
const GUIDE_DAYS = 365 + TREND_DAYS + 1;
const DAY_MS = 86_400_000;

/** One entry per calendar day, oldest first and ending on `end`. */
export async function loadGuideDays(database: PrismaClient, userId: string, end: string, count = GUIDE_DAYS): Promise<GuideDay[]> {
  const metrics = await database.dailyMetric.findMany({
    where: { userId, date: { gte: dateFromKey(addDays(end, 1 - count)), lte: dateFromKey(end) } },
    select: {
      date: true, hrvMs: true, restingHeartRateBpm: true, sleepScore: true, sleepDurationMin: true,
      steps: true, stressAvg: true, spo2Avg: true, bodyBattery: true,
    },
  });
  const byDay = new Map(metrics.map(({ date, ...values }) => [dateToKey(date), values]));
  const empty = {
    hrvMs: null, restingHeartRateBpm: null, sleepScore: null, sleepDurationMin: null,
    steps: null, stressAvg: null, spo2Avg: null, bodyBattery: null,
  };
  return lastDays(end, count).map((date) => ({ date, ...(byDay.get(date) ?? empty) }));
}

/** Workouts between two local calendar days, both included. */
export async function loadWeekActivities(
  database: PrismaClient, userId: string, timeZone: string, start: string, end: string,
): Promise<WeekActivity[]> {
  const activities = await database.activity.findMany({
    // One extra day on each side covers every time zone; days are assigned below.
    where: { userId, startedAt: { gte: new Date(dateFromKey(start).getTime() - DAY_MS), lt: new Date(dateFromKey(end).getTime() + 2 * DAY_MS) } },
    orderBy: { startedAt: "asc" },
    select: { startedAt: true, activityType: true, durationSeconds: true },
  });
  return activities
    .map((activity) => ({
      date: localDateKey(activity.startedAt, timeZone),
      type: activity.activityType,
      minutes: Math.round(activity.durationSeconds / 60),
    }))
    .filter(({ date }) => date >= start && date <= end);
}

export async function loadWeeklySummary(
  database: PrismaClient, userId: string, timeZone: string, monday: string, ageYears: number | null,
) {
  const end = addDays(monday, 6);
  const [days, activities, alerts] = await Promise.all([
    loadGuideDays(database, userId, end, SUMMARY_DAYS),
    loadWeekActivities(database, userId, timeZone, addDays(end, 1 - SUMMARY_DAYS), end),
    database.anomalyAlert.findMany({
      where: { userId, date: { gte: dateFromKey(monday), lte: dateFromKey(end) } },
      orderBy: { date: "asc" },
      select: { id: true, title: true, date: true },
    }),
  ]);
  return { summary: summarizeWeek(days, activities, ageYears), alerts };
}
