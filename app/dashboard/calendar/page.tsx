import { getServerSession } from "next-auth";
import { TrainingCalendar } from "@/components/dashboard/training-calendar";
import { authOptions } from "@/lib/auth";
import { chooseDay } from "@/lib/calendar";
import { dateToKey, DEFAULT_TIME_ZONE } from "@/lib/dates";
import { loadHistory } from "@/lib/history-data";
import { getPrisma } from "@/lib/prisma";
import { sportOf } from "@/lib/training";
import { buildTrendData } from "@/lib/trends";

export const dynamic = "force-dynamic";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ d?: string | string[] }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const userId = session.user.id;
  const user = await database.user.findUnique({ where: { id: userId }, select: { timeZone: true, alertsCheckedThrough: true } });
  const [{ today, firstDay, days, sessions, training }, alerts, { d }] = await Promise.all([
    loadHistory(database, userId, user?.timeZone ?? DEFAULT_TIME_ZONE),
    database.anomalyAlert.findMany({ where: { userId }, select: { id: true, date: true, title: true } }),
    searchParams,
  ]);
  const chosen = chooseDay(d, firstDay, today);
  return (
    <TrainingCalendar
      key={chosen ?? "today"}
      today={today}
      firstDay={firstDay}
      initialDay={chosen ?? today}
      data={buildTrendData(days, training)}
      alerts={alerts.map(({ id, date, title }) => ({ id, title, date: dateToKey(date) }))}
      alertsCheckedThrough={user?.alertsCheckedThrough ? dateToKey(user.alertsCheckedThrough) : null}
      sessions={sessions.map(({ id, day, time, activityType, durationSeconds, distanceMeters }) => ({
        id, day, time, type: activityType, sport: sportOf(activityType), minutes: durationSeconds / 60, km: distanceMeters ? distanceMeters / 1000 : null,
      }))}
    />
  );
}
