import type { PrismaClient } from "@prisma/client";
import { dateFromKey, dateToKey, lastDays, localDateKey } from "@/lib/dates";
import type { GuideDay } from "@/lib/guide";
import { packSessions } from "@/lib/training";

const MIN_DAYS = 90;
const DAY_MS = 86_400_000;
const EMPTY = {
  hrvMs: null, restingHeartRateBpm: null, sleepScore: null, sleepDurationMin: null,
  steps: null, stressAvg: null, spo2Avg: null, bodyBattery: null,
};
const tenth = (value: number) => Math.round(value * 10) / 10;

/** Every stored day and activity of one account, on the person's own calendar. */
export async function loadHistory(database: PrismaClient, userId: string, timeZone: string, now = new Date()) {
  const today = localDateKey(now, timeZone);
  const [metrics, activities] = await Promise.all([
    database.dailyMetric.findMany({
      where: { userId, date: { lte: dateFromKey(today) } },
      orderBy: { date: "asc" },
      select: { date: true, hrvMs: true, restingHeartRateBpm: true, sleepScore: true, sleepDurationMin: true, steps: true, stressAvg: true },
    }),
    database.activity.findMany({
      where: { userId },
      orderBy: { startedAt: "desc" },
      select: {
        activityType: true, startedAt: true, durationSeconds: true, distanceMeters: true, calories: true,
        averageHeartRateBpm: true, maxHeartRateBpm: true, elevationGainMeters: true,
      },
    }),
  ]);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" });
  const seconds = new Map<string, number>();
  const sessions = packSessions(activities.map((activity) => {
    const day = localDateKey(activity.startedAt, timeZone);
    seconds.set(day, (seconds.get(day) ?? 0) + activity.durationSeconds);
    return {
      day,
      time: time.format(activity.startedAt),
      type: activity.activityType,
      minutes: tenth(activity.durationSeconds / 60),
      km: activity.distanceMeters ? Math.round(activity.distanceMeters / 10) / 100 : null,
      heartRate: activity.averageHeartRateBpm,
      maxHeartRate: activity.maxHeartRateBpm,
      climb: activity.elevationGainMeters === null ? null : Math.round(activity.elevationGainMeters),
      calories: activity.calories,
    };
  }));
  const training = new Map([...seconds].map(([day, value]) => [day, Math.round(value / 60)]));

  const firstDay = [metrics[0] && dateToKey(metrics[0].date), sessions.rows.at(-1)?.[0]].filter((day) => day != null).sort()[0] ?? today;
  const count = Math.round((dateFromKey(today).getTime() - dateFromKey(firstDay).getTime()) / DAY_MS) + 1;
  const byDay = new Map(metrics.map(({ date, ...values }) => [dateToKey(date), values]));
  const days: GuideDay[] = lastDays(today, Math.max(MIN_DAYS, count)).map((date) => ({ ...EMPTY, date, ...byDay.get(date) }));
  return { today, firstDay, days, sessions, training };
}
