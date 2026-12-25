import { getServerSession } from "next-auth";
import { MetricGuide } from "@/components/dashboard/metric-guide";
import { authOptions } from "@/lib/auth";
import { addDays, dateFromKey, DEFAULT_TIME_ZONE, localDateKey } from "@/lib/dates";
import { averageAvailable } from "@/lib/metric-guide";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MetricGuidePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const profile = await database.user.findUnique({
    where: { id: session.user.id },
    select: { ageYears: true, heightCm: true, weightKg: true, timeZone: true },
  });
  const timeZone = profile?.timeZone ?? DEFAULT_TIME_ZONE;
  const today = localDateKey(new Date(), timeZone);
  const weekStart = addDays(today, -6);
  const [metrics, activityCandidates] = await Promise.all([
    database.dailyMetric.findMany({
      where: { userId: session.user.id, date: { gte: dateFromKey(weekStart), lte: dateFromKey(today) } },
      select: {
        hrvMs: true,
        restingHeartRateBpm: true,
        sleepDurationMin: true,
        sleepScore: true,
        steps: true,
        stressAvg: true,
        bodyBattery: true,
        spo2Avg: true,
      },
    }),
    database.activity.findMany({
      where: { userId: session.user.id, startedAt: { gte: dateFromKey(addDays(weekStart, -1)) } },
      select: { startedAt: true, durationSeconds: true },
    }),
  ]);
  const activities = activityCandidates.filter(
    (activity) => localDateKey(activity.startedAt, timeZone) >= weekStart,
  );

  const recent = {
    daysAvailable: metrics.length,
    hrvMs: averageAvailable(metrics.map((metric) => metric.hrvMs)),
    restingHeartRateBpm: averageAvailable(metrics.map((metric) => metric.restingHeartRateBpm)),
    sleepDurationMin: averageAvailable(metrics.map((metric) => metric.sleepDurationMin)),
    sleepScore: averageAvailable(metrics.map((metric) => metric.sleepScore)),
    steps: averageAvailable(metrics.map((metric) => metric.steps)),
    stressAvg: averageAvailable(metrics.map((metric) => metric.stressAvg)),
    bodyBattery: averageAvailable(metrics.map((metric) => metric.bodyBattery)),
    spo2Avg: averageAvailable(metrics.map((metric) => metric.spo2Avg)),
    activityCount: activities.length,
    activityMinutes: activities.length
      ? Math.round(activities.reduce((sum, activity) => sum + activity.durationSeconds, 0) / 60)
      : null,
  };

  return (
    <MetricGuide
      profile={{
        ageYears: profile?.ageYears ?? null,
        heightCm: profile?.heightCm ?? null,
        weightKg: profile?.weightKg ?? null,
      }}
      timeZone={timeZone}
      timeZones={[...new Set([timeZone, "UTC", ...Intl.supportedValuesOf("timeZone")])].sort()}
      recent={recent}
    />
  );
}
