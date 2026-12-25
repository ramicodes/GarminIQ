import type { PrismaClient } from "@prisma/client";
import { addDays, dateFromKey, dateToKey, formatDateKey, lastDays, localDateKey } from "@/lib/dates";
import { averageAvailable } from "@/lib/metric-guide";
import { computeReadiness } from "@/lib/readiness";

const HISTORY_DAYS = 90;
const DAY_MS = 86_400_000;

export async function loadOverview(database: PrismaClient, userId: string, timeZone: string, now = new Date()) {
  const today = localDateKey(now, timeZone);
  const start = addDays(today, -(HISTORY_DAYS - 1));
  const [metrics, latestRecord, history, recentActivities, alerts] = await Promise.all([
    database.dailyMetric.findMany({
      where: { userId, date: { gte: dateFromKey(start), lte: dateFromKey(today) } },
    }),
    database.dailyMetric.findFirst({
      where: { userId },
      orderBy: { date: "desc" },
      select: { date: true },
    }),
    database.activity.findMany({
      // One extra day covers time zones ahead of UTC; days are assigned below.
      where: { userId, startedAt: { gte: new Date(dateFromKey(start).getTime() - DAY_MS) } },
      select: { startedAt: true, durationSeconds: true },
    }),
    database.activity.findMany({ where: { userId }, orderBy: { startedAt: "desc" }, take: 4 }),
    database.anomalyAlert.findMany({
      where: { userId, status: "OPEN" },
      orderBy: { date: "desc" },
      take: 20,
    }),
  ]);

  const metricsByDay = new Map(metrics.map((metric) => [dateToKey(metric.date), metric]));
  const secondsByDay = new Map<string, number>();
  for (const activity of history) {
    const key = localDateKey(activity.startedAt, timeZone);
    secondsByDay.set(key, (secondsByDay.get(key) ?? 0) + activity.durationSeconds);
  }

  const week = lastDays(today, 7);
  const weekMetrics = week.flatMap((day) => metricsByDay.get(day) ?? []);
  const weekSeconds = week.reduce((sum, day) => sum + (secondsByDay.get(day) ?? 0), 0);
  const todayMetric = metricsByDay.get(today) ?? null;

  return {
    today,
    latestDate: latestRecord ? dateToKey(latestRecord.date) : null,
    todayMetric,
    readiness: computeReadiness(todayMetric),
    averageSteps: averageAvailable(weekMetrics.map((metric) => metric.steps)),
    averageSleepMin: averageAvailable(weekMetrics.map((metric) => metric.sleepDurationMin)),
    averageHrvMs: averageAvailable(weekMetrics.map((metric) => metric.hrvMs)),
    trainingMinutes: weekSeconds ? Math.round(weekSeconds / 60) : null,
    series: lastDays(today, HISTORY_DAYS).map((day) => {
      const metric = metricsByDay.get(day);
      return {
        date: formatDateKey(day),
        recorded: metric !== undefined,
        hrvMs: metric?.hrvMs ?? null,
        sleepScore: metric?.sleepScore ?? null,
        restingHeartRateBpm: metric?.restingHeartRateBpm ?? null,
        trainingMinutes: Math.round((secondsByDay.get(day) ?? 0) / 60),
      };
    }),
    recentActivities,
    alerts,
  };
}
