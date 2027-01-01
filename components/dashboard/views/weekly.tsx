import { WeeklySummaryView } from "@/components/dashboard/weekly-summary";
import { addDays, dateToKey, localDateKey } from "@/lib/dates";
import { loadWeeklySummary } from "@/lib/guide-data";
import { readGuidanceProfile } from "@/lib/profile";
import { chooseWeek, lastFinishedWeek, mondayOf } from "@/lib/weekly";
import type { Viewer } from "@/lib/viewer";

export async function WeeklyView({ viewer, searchParams }: { viewer: Viewer; searchParams: Promise<{ week?: string | string[] }> }) {
  const { database, userId } = viewer;
  const [user, oldest] = await Promise.all([
    database.user.findUnique({
      where: { id: userId },
      select: { ageYears: true, sex: true, trainingBackground: true, goal: true, timeZone: true },
    }),
    database.dailyMetric.findFirst({ where: { userId }, orderBy: { date: "asc" }, select: { date: true } }),
  ]);
  if (!user) return null;
  const today = localDateKey(new Date(), user.timeZone);
  const oldestDay = oldest ? dateToKey(oldest.date) : null;
  const monday = chooseWeek((await searchParams).week, today, oldestDay);
  const { summary, alerts } = await loadWeeklySummary(database, userId, user.timeZone, monday, user.ageYears);
  return (
    <WeeklySummaryView
      summary={summary}
      assistant={viewer.assistant}
      alerts={alerts.map(({ id, title, date }) => ({ id, title, date: dateToKey(date) }))}
      profile={{ ageYears: user.ageYears, ...readGuidanceProfile(user) }}
      previousWeek={oldestDay && monday > mondayOf(oldestDay) ? addDays(monday, -7) : null}
      nextWeek={monday < lastFinishedWeek(today) ? addDays(monday, 7) : null}
    />
  );
}
