import { getServerSession } from "next-auth";
import { ActivityBrowser } from "@/components/dashboard/activity-browser";
import { authOptions } from "@/lib/auth";
import { DEFAULT_TIME_ZONE } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ActivitiesPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const user = await getPrisma().user.findUnique({
    where: { id: session.user.id },
    select: { timeZone: true },
  });
  const activities = await getPrisma().activity.findMany({
    where: { userId: session.user.id },
    orderBy: { startedAt: "desc" },
    take: 500,
    select: {
      id: true,
      activityType: true,
      startedAt: true,
      durationSeconds: true,
      distanceMeters: true,
      averageHeartRateBpm: true,
    },
  });

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Activities</h1>
        <p className="mt-1 text-sm text-muted">Search and review your recent training sessions.</p>
      </div>
      <ActivityBrowser activities={activities} timeZone={user?.timeZone ?? DEFAULT_TIME_ZONE} />
    </div>
  );
}
