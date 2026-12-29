import { getServerSession } from "next-auth";
import { HealthTrendsExplorer, type WeekVerdict } from "@/components/dashboard/health-trends-explorer";
import { authOptions } from "@/lib/auth";
import { dateFromKey, DEFAULT_TIME_ZONE, localDateKey } from "@/lib/dates";
import { describeSignal } from "@/lib/guide";
import { loadGuideDays } from "@/lib/guide-data";
import { getPrisma } from "@/lib/prisma";
import { buildTrendData, TREND_KEYS, trendRange, type TrendKey } from "@/lib/trends";

export const dynamic = "force-dynamic";
const MIN_DAYS = 90;
const DAY_MS = 86_400_000;

export default async function HealthTrendsPage({ searchParams }: { searchParams: Promise<{ m?: string | string[]; r?: string | string[] }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const userId = session.user.id;
  const [user, oldest, activities, { m, r }] = await Promise.all([
    database.user.findUnique({ where: { id: userId }, select: { timeZone: true } }),
    database.dailyMetric.findFirst({ where: { userId }, orderBy: { date: "asc" }, select: { date: true } }),
    database.activity.findMany({ where: { userId }, select: { startedAt: true, durationSeconds: true } }),
    searchParams,
  ]);
  const timeZone = user?.timeZone ?? DEFAULT_TIME_ZONE;
  const today = localDateKey(new Date(), timeZone);
  const count = oldest ? Math.round((dateFromKey(today).getTime() - oldest.date.getTime()) / DAY_MS) + 1 : 0;
  const days = await loadGuideDays(database, userId, today, Math.max(MIN_DAYS, count));
  const training = new Map<string, number>();
  for (const { startedAt, durationSeconds } of activities) {
    const day = localDateKey(startedAt, timeZone);
    training.set(day, (training.get(day) ?? 0) + durationSeconds / 60);
  }
  for (const [day, minutes] of training) training.set(day, Math.round(minutes));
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
