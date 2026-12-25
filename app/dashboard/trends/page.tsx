import { getServerSession } from "next-auth";
import { HealthTrendsExplorer } from "@/components/dashboard/health-trends-explorer";
import { authOptions } from "@/lib/auth";
import { addDays, dateFromKey, dateToKey, DEFAULT_TIME_ZONE, formatDateKey, lastDays, localDateKey } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
const HISTORY_DAYS = 90;

export default async function HealthTrendsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const user = await getPrisma().user.findUnique({
    where: { id: session.user.id },
    select: { timeZone: true },
  });
  const today = localDateKey(new Date(), user?.timeZone ?? DEFAULT_TIME_ZONE);
  const metrics = await getPrisma().dailyMetric.findMany({
    where: {
      userId: session.user.id,
      date: { gte: dateFromKey(addDays(today, -(HISTORY_DAYS - 1))), lte: dateFromKey(today) },
    },
    select: {
      date: true,
      hrvMs: true,
      sleepScore: true,
      restingHeartRateBpm: true,
      steps: true,
      bodyBattery: true,
    },
  });
  const byDay = new Map(metrics.map((metric) => [dateToKey(metric.date), metric]));
  // One entry per calendar day, so ranges count days and gaps stay visible in time.
  const data = lastDays(today, HISTORY_DAYS).map((day) => {
    const metric = byDay.get(day);
    return {
      date: formatDateKey(day),
      hrvMs: metric?.hrvMs ?? null,
      sleepScore: metric?.sleepScore ?? null,
      restingHeartRateBpm: metric?.restingHeartRateBpm ?? null,
      steps: metric?.steps ?? null,
      bodyBattery: metric?.bodyBattery ?? null,
    };
  });

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Health trends</h1>
        <p className="mt-1 text-sm text-muted">Choose a measure and time range to explore your recorded signals.</p>
      </div>
      <HealthTrendsExplorer data={data} />
    </div>
  );
}
