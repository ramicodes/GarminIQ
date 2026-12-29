import { getServerSession } from "next-auth";
import { TrainingExplorer } from "@/components/dashboard/training/training-explorer";
import { authOptions } from "@/lib/auth";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";
import { loadHistory } from "@/lib/history-data";
import { getPrisma } from "@/lib/prisma";
import { buildTrendData } from "@/lib/trends";

export const dynamic = "force-dynamic";

export default async function TrainingPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const user = await database.user.findUnique({ where: { id: session.user.id }, select: { timeZone: true } });
  const { today, firstDay, days, sessions, training } = await loadHistory(database, session.user.id, user?.timeZone ?? DEFAULT_TIME_ZONE);
  const { start, series: { hrvMs, restingHeartRateBpm } } = buildTrendData(days, training);
  return <TrainingExplorer today={today} firstDay={firstDay} packed={sessions} mornings={{ start, hrvMs, restingHeartRateBpm }} />;
}
