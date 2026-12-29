import { getServerSession } from "next-auth";
import { HealthTrendsExplorer, type WeekVerdict } from "@/components/dashboard/health-trends-explorer";
import { authOptions } from "@/lib/auth";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";
import { describeSignal } from "@/lib/guide";
import { loadHistory } from "@/lib/history-data";
import { getPrisma } from "@/lib/prisma";
import { buildTrendData, TREND_KEYS, trendRange, type TrendKey } from "@/lib/trends";

export const dynamic = "force-dynamic";

export default async function HealthTrendsPage({ searchParams }: { searchParams: Promise<{ m?: string | string[]; r?: string | string[] }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const user = await database.user.findUnique({ where: { id: session.user.id }, select: { timeZone: true } });
  const { days, training } = await loadHistory(database, session.user.id, user?.timeZone ?? DEFAULT_TIME_ZONE);
  const { m, r } = await searchParams;
  const verdicts = Object.fromEntries(TREND_KEYS.map((key) => {
    const { week, usual, comparison } = describeSignal(days, key);
    return [key, { week: week?.value ?? null, usual: usual && [usual.low, usual.high], comparison }];
  })) as Record<TrendKey, WeekVerdict>;
  return (
    <HealthTrendsExplorer
      data={buildTrendData(days, training)}
      verdicts={verdicts}
      initialMeasure={TREND_KEYS.find((key) => key === m) ?? "hrvMs"}
      initialRange={trendRange(r)}
    />
  );
}
