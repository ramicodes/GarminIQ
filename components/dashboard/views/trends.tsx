import { HealthTrendsExplorer, type WeekVerdict } from "@/components/dashboard/health-trends-explorer";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";
import { describeSignal } from "@/lib/guide";
import { loadHistory } from "@/lib/history-data";
import { buildTrendData, TREND_KEYS, trendRange, type TrendKey } from "@/lib/trends";
import type { Viewer } from "@/lib/viewer";

export async function TrendsView({ viewer, searchParams }: { viewer: Viewer; searchParams: Promise<{ m?: string | string[]; r?: string | string[] }> }) {
  const { database, userId } = viewer;
  const user = await database.user.findUnique({ where: { id: userId }, select: { timeZone: true } });
  const { days, training } = await loadHistory(database, userId, user?.timeZone ?? DEFAULT_TIME_ZONE);
  const { m, r } = await searchParams;
  const verdicts = Object.fromEntries(TREND_KEYS.map((key) => {
    const { week, usual, comparison } = describeSignal(days, key);
    return [key, { week: week?.value ?? null, usual: usual && [usual.low, usual.high], comparison }];
  })) as Record<TrendKey, WeekVerdict>;
  return (
    <HealthTrendsExplorer
      data={buildTrendData(days, training)}
      verdicts={verdicts}
      initialMeasure={TREND_KEYS.find((key) => key === m) ?? (days.some(({ hrvMs }) => hrvMs !== null) ? "hrvMs" : "sleepDurationMin")}
      initialRange={trendRange(r)}
    />
  );
}
