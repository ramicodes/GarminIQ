import { TrainingCalendar } from "@/components/dashboard/training-calendar";
import { chooseDay } from "@/lib/calendar";
import { dateToKey, DEFAULT_TIME_ZONE } from "@/lib/dates";
import { loadHistory } from "@/lib/history-data";
import { buildTrendData } from "@/lib/trends";
import type { Viewer } from "@/lib/viewer";

export async function CalendarView({ viewer, searchParams }: { viewer: Viewer; searchParams: Promise<{ d?: string | string[] }> }) {
  const { database, userId } = viewer;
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
      packed={sessions}
    />
  );
}
