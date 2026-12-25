import { getServerSession } from "next-auth";
import { TrainingCalendar } from "@/components/dashboard/training-calendar";
import { authOptions } from "@/lib/auth";
import { addDays, dateFromKey, dateToKey, DEFAULT_TIME_ZONE, localDateKey } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const user = await getPrisma().user.findUnique({
    where: { id: session.user.id },
    select: { timeZone: true },
  });
  const timeZone = user?.timeZone ?? DEFAULT_TIME_ZONE;
  const today = localDateKey(new Date(), timeZone);
  const start = dateFromKey(today);
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() - 11);

  const [metrics, activities] = await Promise.all([
    getPrisma().dailyMetric.findMany({
      where: { userId: session.user.id, date: { gte: start } },
      orderBy: { date: "asc" },
      select: { date: true, steps: true, sleepScore: true },
    }),
    getPrisma().activity.findMany({
      where: { userId: session.user.id, startedAt: { gte: dateFromKey(addDays(dateToKey(start), -1)) } },
      orderBy: { startedAt: "asc" },
      select: { id: true, activityType: true, startedAt: true, durationSeconds: true },
    }),
  ]);
  const byDate = new Map<string, {
    date: string;
    steps: number | null;
    sleepScore: number | null;
    activities: Array<{ id: string; activityType: string; durationSeconds: number }>;
  }>();
  for (const metric of metrics) {
    const date = dateToKey(metric.date);
    byDate.set(date, { date, steps: metric.steps, sleepScore: metric.sleepScore, activities: [] });
  }
  for (const activity of activities) {
    const date = localDateKey(activity.startedAt, timeZone);
    const entry = byDate.get(date) ?? { date, steps: null, sleepScore: null, activities: [] };
    entry.activities.push({
      id: activity.id,
      activityType: activity.activityType,
      durationSeconds: activity.durationSeconds,
    });
    byDate.set(date, entry);
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
        <p className="mt-1 text-sm text-muted">Browse training and daily health readings by date.</p>
      </div>
      <TrainingCalendar today={today} entries={[...byDate.values()]} />
    </div>
  );
}
