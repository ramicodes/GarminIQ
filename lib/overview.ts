import type { PrismaClient } from "@prisma/client";
import { loadDailyRecords } from "@/lib/daily-records";
import { addDays, dateFromKey, dateToKey, localDateKey } from "@/lib/dates";
import { averageAvailable } from "@/lib/metric-guide";
import { computeReadiness } from "@/lib/readiness";
import { testRelationships } from "@/lib/relationships";
import { buildHistory } from "@/lib/today";

export async function loadOverview(database: PrismaClient, userId: string, timeZone: string, now = new Date()) {
  const today = localDateKey(now, timeZone);
  const [days, weekMetrics, latestRecord, recentActivities, alerts, user] = await Promise.all([
    loadDailyRecords(database, userId, timeZone, today),
    database.dailyMetric.findMany({
      where: { userId, date: { gte: dateFromKey(addDays(today, -6)), lte: dateFromKey(today) } },
      select: { date: true, steps: true, sleepDurationMin: true, hrvMs: true, restingHeartRateBpm: true },
    }),
    database.dailyMetric.findFirst({ where: { userId }, orderBy: { date: "desc" }, select: { date: true } }),
    database.activity.findMany({ where: { userId }, orderBy: { startedAt: "desc" }, take: 4 }),
    database.anomalyAlert.findMany({
      where: { userId, status: "OPEN" },
      orderBy: { date: "desc" },
      take: 20,
    }),
    database.user.findUnique({ where: { id: userId }, select: { alertsCheckedThrough: true } }),
  ]);
  const weekTraining = days.slice(-7).reduce((sum, day) => sum + (day.trainingMinutes ?? 0), 0);

  const stepsByDay = new Map(weekMetrics.map((metric) => [dateToKey(metric.date), metric.steps]));

  return {
    today,
    history: buildHistory(days),
    week: days.slice(-7).map((day) => ({
      date: day.date,
      steps: stepsByDay.get(day.date) ?? null,
      sleepDurationMin: day.sleepDurationMin,
      hrvMs: day.hrvMs,
      restingHeartRateBpm: day.restingHeartRateBpm,
      trainingMinutes: day.trainingMinutes,
    })),
    trainingYear: days.map((day) => ({ date: day.date, minutes: day.trainingMinutes })),
    latestDate: latestRecord ? dateToKey(latestRecord.date) : null,
    readiness: computeReadiness(days),
    relationships: testRelationships(days),
    averageSteps: averageAvailable(weekMetrics.map((metric) => metric.steps)),
    averageSleepMin: averageAvailable(weekMetrics.map((metric) => metric.sleepDurationMin)),
    averageHrvMs: averageAvailable(weekMetrics.map((metric) => metric.hrvMs)),
    averageRestingHeartRate: averageAvailable(weekMetrics.map((metric) => metric.restingHeartRateBpm)),
    trainingMinutes: weekTraining || null,
    recentActivities,
    alerts,
    alertsCheckedThrough: user?.alertsCheckedThrough ? dateToKey(user.alertsCheckedThrough) : null,
  };
}
