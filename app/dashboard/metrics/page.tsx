import { getServerSession } from "next-auth";
import { MetricGuide } from "@/components/dashboard/metric-guide";
import { authOptions } from "@/lib/auth";
import { averageAvailable } from "@/lib/metric-guide";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MetricGuidePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const [profile, metrics, activityCount, activityDuration] = await Promise.all([
    database.user.findUnique({
      where: { id: session.user.id },
      select: { ageYears: true, heightCm: true, weightKg: true },
    }),
    database.dailyMetric.findMany({
      where: { userId: session.user.id, date: { gte: new Date(Date.now() - 6 * 86400000) } },
      orderBy: { date: "desc" },
      take: 7,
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
    database.activity.count({
      where: {
        userId: session.user.id,
        startedAt: { gte: new Date(Date.now() - 7 * 86400000) },
      },
    }),
    database.activity.aggregate({
      where: {
        userId: session.user.id,
        startedAt: { gte: new Date(Date.now() - 7 * 86400000) },
      },
      _sum: { durationSeconds: true },
    }),
  ]);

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
    activityCount,
    activityMinutes: activityDuration._sum.durationSeconds === null
      ? null
      : Math.round(activityDuration._sum.durationSeconds / 60),
  };

  return (
    <MetricGuide
      profile={{
        ageYears: profile?.ageYears ?? null,
        heightCm: profile?.heightCm ?? null,
        weightKg: profile?.weightKg ?? null,
      }}
      recent={recent}
    />
  );
}
