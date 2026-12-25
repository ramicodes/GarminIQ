import { getServerSession } from "next-auth";
import { HealthTrendsExplorer } from "@/components/dashboard/health-trends-explorer";
import { authOptions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function HealthTrendsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const metrics = await getPrisma().dailyMetric.findMany({
    where: { userId: session.user.id },
    orderBy: { date: "asc" },
    take: 365,
    select: {
      date: true,
      hrvMs: true,
      sleepScore: true,
      restingHeartRateBpm: true,
      steps: true,
      bodyBattery: true,
    },
  });
  const data = metrics.map((metric) => ({
    ...metric,
    date: metric.date.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }),
  }));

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
