import { getServerSession } from "next-auth";
import { WeeklySummaryView } from "@/components/dashboard/weekly-summary";
import { assistantFor } from "@/lib/assistant-model";
import { authOptions } from "@/lib/auth";
import { addDays, dateToKey, localDateKey } from "@/lib/dates";
import { loadWeeklySummary } from "@/lib/guide-data";
import { getPrisma } from "@/lib/prisma";
import { readGuidanceProfile } from "@/lib/profile";
import { chooseWeek, lastFinishedWeek, mondayOf } from "@/lib/weekly";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function WeeklySummaryPage({ searchParams }: { searchParams: Promise<{ week?: string | string[] }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const userId = session.user.id;
  const [user, oldest] = await Promise.all([
    database.user.findUnique({
      where: { id: userId },
      select: { email: true, ageYears: true, sex: true, trainingBackground: true, goal: true, timeZone: true },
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
      assistant={Boolean(assistantFor(user.email))}
      alerts={alerts.map(({ id, title, date }) => ({ id, title, date: dateToKey(date) }))}
      profile={{ ageYears: user.ageYears, ...readGuidanceProfile(user) }}
      previousWeek={oldestDay && monday > mondayOf(oldestDay) ? addDays(monday, -7) : null}
      nextWeek={monday < lastFinishedWeek(today) ? addDays(monday, 7) : null}
    />
  );
}
