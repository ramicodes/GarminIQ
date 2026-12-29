import type { PrismaClient } from "@prisma/client";
import { dateFromKey, dateToKey, localDateKey } from "@/lib/dates";
import { loadGuideDays } from "@/lib/guide-data";

const MIN_DAYS = 90;
const DAY_MS = 86_400_000;

/** Every stored day and activity of one account, on the person's own calendar. */
export async function loadHistory(database: PrismaClient, userId: string, timeZone: string, now = new Date()) {
  const today = localDateKey(now, timeZone);
  const [oldest, activities] = await Promise.all([
    database.dailyMetric.findFirst({ where: { userId }, orderBy: { date: "asc" }, select: { date: true } }),
    database.activity.findMany({ where: { userId }, orderBy: { startedAt: "desc" } }),
  ]);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" });
  const sessions = activities.map((activity) => ({
    ...activity,
    day: localDateKey(activity.startedAt, timeZone),
    time: time.format(activity.startedAt),
  }));
  const firstDay = [oldest && dateToKey(oldest.date), sessions.at(-1)?.day].filter((day) => day != null).sort()[0] ?? today;
  const count = Math.round((dateFromKey(today).getTime() - dateFromKey(firstDay).getTime()) / DAY_MS) + 1;
  const days = await loadGuideDays(database, userId, today, Math.max(MIN_DAYS, count));
  const seconds = new Map<string, number>();
  for (const { day, durationSeconds } of sessions) seconds.set(day, (seconds.get(day) ?? 0) + durationSeconds);
  const training = new Map([...seconds].map(([day, value]) => [day, Math.round(value / 60)]));
  return { today, firstDay, days, sessions, training };
}
