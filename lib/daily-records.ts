import type { PrismaClient } from "@prisma/client";
import type { DayRecord } from "@/lib/baseline";
import { addDays, dateFromKey, dateToKey, lastDays, localDateKey } from "@/lib/dates";

export const RECORD_DAYS = 365;
const DAY_MS = 86_400_000;

/** One entry per calendar day for the past year, oldest first and ending on `today`. */
export async function loadDailyRecords(
  database: PrismaClient,
  userId: string,
  timeZone: string,
  today: string,
): Promise<DayRecord[]> {
  const start = addDays(today, 1 - RECORD_DAYS);
  const [metrics, activities] = await Promise.all([
    database.dailyMetric.findMany({
      where: { userId, date: { gte: dateFromKey(start), lte: dateFromKey(today) } },
      select: { date: true, hrvMs: true, restingHeartRateBpm: true, sleepScore: true, sleepDurationMin: true },
    }),
    database.activity.findMany({
      // One extra day covers time zones ahead of UTC; days are assigned below.
      where: { userId, startedAt: { gte: new Date(dateFromKey(start).getTime() - DAY_MS) } },
      select: { startedAt: true, durationSeconds: true },
    }),
  ]);
  const metricsByDay = new Map(metrics.map((metric) => [dateToKey(metric.date), metric]));
  const secondsByDay = new Map<string, number>();
  for (const activity of activities) {
    const key = localDateKey(activity.startedAt, timeZone);
    secondsByDay.set(key, (secondsByDay.get(key) ?? 0) + activity.durationSeconds);
  }
  return lastDays(today, RECORD_DAYS).map((date) => {
    const metric = metricsByDay.get(date);
    const seconds = secondsByDay.get(date) ?? (metric ? 0 : null);
    return {
      date,
      hrvMs: metric?.hrvMs ?? null,
      restingHeartRateBpm: metric?.restingHeartRateBpm ?? null,
      sleepScore: metric?.sleepScore ?? null,
      sleepDurationMin: metric?.sleepDurationMin ?? null,
      trainingMinutes: seconds === null ? null : Math.round(seconds / 60),
    };
  });
}
