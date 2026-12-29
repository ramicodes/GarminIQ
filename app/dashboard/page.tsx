import { Activity, Footprints, HeartPulse, Moon } from "lucide-react";
import { getServerSession } from "next-auth";
import { AnomalyAlerts } from "@/components/dashboard/anomaly-alerts";
import { ReadinessCard } from "@/components/dashboard/readiness-card";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { RelationshipsCard } from "@/components/dashboard/relationships-card";
import { authOptions } from "@/lib/auth";
import { formatDateKey, greetingFor } from "@/lib/dates";
import { loadOverview } from "@/lib/overview";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const user = await database.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, timeZone: true },
  });
  if (!user) return null;
  const now = new Date();
  const overview = await loadOverview(database, session.user.id, user.timeZone, now);
  const { averageSteps, averageSleepMin, averageHrvMs, trainingMinutes } = overview;
  const todayLabel = formatDateKey(overview.today, { weekday: "long", month: "long", day: "numeric" });
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-muted">{todayLabel.toUpperCase()}</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{greetingFor(now, user.timeZone)}, {user.name?.split(/\s+/)[0] ?? "there"}</h1>
          <p className="mt-2 text-sm text-muted">A little context for how you&apos;re feeling today.</p>
        </div>
        <div className="rounded-lg border border-line bg-white px-3.5 py-2.5 text-xs font-medium text-muted">
          Latest health record <span className="ml-1 font-semibold text-ink">{overview.latestDate ? formatDateKey(overview.latestDate) : "None yet"}</span>
        </div>
      </div>

      {!overview.latestDate && (
        <div className="mt-6 rounded-lg border border-teal-border bg-teal-soft px-4 py-3 text-xs leading-5 text-ink">
          No health data is available yet. Use <span className="font-semibold">Sync data</span> above after connecting Garmin Personal API in{" "}
          <a href="/dashboard/settings" className="font-semibold text-teal underline">Settings</a>.
        </div>
      )}

      <div className="mt-7 grid items-start gap-5 xl:grid-cols-[1.4fr_1fr]">
        <ReadinessCard readiness={overview.readiness} />
        <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="text-xs font-medium text-muted">YOUR LAST 7 DAYS</div>
          <h2 className="mt-2 text-lg font-semibold tracking-tight">A week in signals</h2>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <SummaryMetric icon={<Footprints size={16} />} label="Daily steps" value={averageSteps == null ? "—" : `${Math.round(averageSteps).toLocaleString()}`} unit="avg / day" />
            <SummaryMetric icon={<Moon size={16} />} label="Sleep" value={averageSleepMin == null ? "—" : `${(averageSleepMin / 60).toFixed(1)}h`} unit="nightly avg" />
            <SummaryMetric icon={<HeartPulse size={16} />} label="HRV" value={averageHrvMs == null ? "—" : `${Math.round(averageHrvMs)}`} unit="ms average" />
            <SummaryMetric icon={<Activity size={16} />} label="Training" value={trainingMinutes == null ? "—" : `${trainingMinutes}`} unit="minutes" />
          </div>
          <p className="mt-4 text-[11px] leading-5 text-muted">Averages are descriptive signals, not medical advice.</p>
          <a href="/dashboard/weekly" className="mt-2 inline-block text-xs font-medium text-teal hover:underline">See last week against your usual</a>
        </section>
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          <RelationshipsCard relationships={overview.relationships} />
          <RecentActivity activities={overview.recentActivities} timeZone={user.timeZone} />
        </div>
        <AnomalyAlerts alerts={overview.alerts} checkedThrough={overview.alertsCheckedThrough} />
      </div>
    </>
  );
}

function SummaryMetric({
  icon,
  label,
  value,
  unit,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit: string;
}) {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5">
      <div className="flex items-center gap-2 text-[11px] text-muted">{icon}{label}</div>
      <div className="mt-3 text-xl font-semibold tracking-tight">{value}</div>
      <div className="mt-0.5 text-[10px] text-muted">{unit}</div>
    </div>
  );
}
