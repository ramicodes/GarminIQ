import { getServerSession } from "next-auth";
import { TrainingExplorer } from "@/components/dashboard/training/training-explorer";
import { authOptions } from "@/lib/auth";
import { addDays, dateFromKey, DEFAULT_TIME_ZONE } from "@/lib/dates";
import { loadHistory } from "@/lib/history-data";
import { getPrisma } from "@/lib/prisma";
import { sportOf, type Reading, type Session } from "@/lib/training";
import { buildTrendData, type TrendKey } from "@/lib/trends";

export const dynamic = "force-dynamic";

export default async function TrainingPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const user = await database.user.findUnique({ where: { id: session.user.id }, select: { timeZone: true } });
  const { today, firstDay, days, sessions, training } = await loadHistory(database, session.user.id, user?.timeZone ?? DEFAULT_TIME_ZONE);
  const trends = buildTrendData(days, training);
  const start = dateFromKey(trends.start).getTime();
  const reading = (key: TrendKey, day: string): Reading | null => {
    const index = Math.round((dateFromKey(day).getTime() - start) / 86_400_000);
    const { values, low, high } = trends.series[key];
    const value = values[index];
    return value == null ? null : { value, low: low[index], high: high[index] };
  };
  return (
    <TrainingExplorer
      today={today}
      firstDay={firstDay}
      sessions={sessions.map((activity): Session => ({
        id: activity.id,
        day: activity.day,
        time: activity.time,
        type: activity.activityType,
        sport: sportOf(activity.activityType),
        minutes: Math.round(activity.durationSeconds / 6) / 10,
        km: activity.distanceMeters ? Math.round(activity.distanceMeters / 10) / 100 : null,
        heartRate: activity.averageHeartRateBpm,
        maxHeartRate: activity.maxHeartRateBpm,
        climb: activity.elevationGainMeters === null ? null : Math.round(activity.elevationGainMeters),
        calories: activity.calories,
        // Garmin files a night under the day it ends.
        nextHrv: reading("hrvMs", addDays(activity.day, 1)),
        nextRestingHeartRate: reading("restingHeartRateBpm", addDays(activity.day, 1)),
      }))}
    />
  );
}
