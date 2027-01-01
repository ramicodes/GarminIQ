import { TrainingExplorer } from "@/components/dashboard/training/training-explorer";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";
import { loadHistory } from "@/lib/history-data";
import { buildTrendData } from "@/lib/trends";
import type { Viewer } from "@/lib/viewer";

export async function TrainingView({ viewer }: { viewer: Viewer }) {
  const { database, userId } = viewer;
  const user = await database.user.findUnique({ where: { id: userId }, select: { timeZone: true } });
  const { today, firstDay, days, sessions, training } = await loadHistory(database, userId, user?.timeZone ?? DEFAULT_TIME_ZONE);
  const { start, series: { hrvMs, restingHeartRateBpm } } = buildTrendData(days, training);
  return <TrainingExplorer today={today} firstDay={firstDay} packed={sessions} mornings={{ start, hrvMs, restingHeartRateBpm }} />;
}
