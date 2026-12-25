import { Activity, Footprints, HeartPulse, Moon } from "lucide-react";
import { getServerSession } from "next-auth";
import { AnomalyAlerts } from "@/components/dashboard/anomaly-alerts";
import { CorrelationExplorer } from "@/components/dashboard/correlation-explorer";
import { ReadinessCard } from "@/components/dashboard/readiness-card";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { authOptions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function computeReadiness(metric: {
  hrvMs: number | null;
  sleepScore: number | null;
  restingHeartRateBpm: number | null;
  bodyBattery: number | null;
}) {
  const signals = [
    metric.hrvMs == null ? null : Math.max(0, Math.min(100, (metric.hrvMs - 25) * 1.35)),
    metric.sleepScore,
    metric.restingHeartRateBpm == null
      ? null
      : Math.max(0, Math.min(100, 100 - (metric.restingHeartRateBpm - 48) * 4)),
    metric.bodyBattery,
  ].filter((value): value is number => value != null);
  return signals.length ? Math.round(signals.reduce((sum, value) => sum + value, 0) / signals.length) : 0;
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const todayLabel = new Date().toLocaleDateString("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const database = getPrisma();
  const user = await database.user.findUnique({
    where: { id: session.user.id },
    include: {
      dailyMetrics: { orderBy: { date: "asc" }, take: 90 },
      activities: { orderBy: { startedAt: "desc" }, take: 4 },
      anomalyAlerts: {
        where: { status: "OPEN" },
        orderBy: { date: "desc" },
        take: 3,
      },
    },
  });
  const metrics = user?.dailyMetrics ?? [];
  const latest = metrics.at(-1);
  const activityHistory = database && user && metrics.length
    ? await database.activity.findMany({
        where: {
          userId: user.id,
          startedAt: { gte: metrics[0].date },
        },
        select: { startedAt: true, durationSeconds: true },
      })
    : [];
  const trainingMinutesByDate = new Map<string, number>();
  for (const activity of activityHistory) {
    const key = activity.startedAt.toISOString().slice(0, 10);
    trainingMinutesByDate.set(
      key,
      (trainingMinutesByDate.get(key) ?? 0) + Math.round(activity.durationSeconds / 60),
    );
  }
  const readiness = latest ? computeReadiness(latest) : 0;
  const average = (values: Array<number | null | undefined>) => {
    const available = values.filter((value): value is number => value != null);
    return available.length ? available.reduce((sum, value) => sum + value, 0) / available.length : null;
  };
  const lastSeven = metrics.slice(-7);
  const averageSteps = average(lastSeven.map((metric) => metric.steps));
  const averageSleep = average(lastSeven.map((metric) => metric.sleepDurationMin));
  const averageHrv = average(lastSeven.map((metric) => metric.hrvMs));
  const recentLoad = database && user
    ? await database.activity.aggregate({
        where: { userId: user.id, startedAt: { gte: new Date(Date.now() - 7 * 86400000) } },
        _sum: { durationSeconds: true },
      })
    : null;
  const correlationData = metrics.map((metric) => ({
    date: metric.date.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }),
    hrvMs: metric.hrvMs,
    sleepScore: metric.sleepScore,
    restingHeartRateBpm: metric.restingHeartRateBpm,
    trainingMinutes: trainingMinutesByDate.get(metric.date.toISOString().slice(0, 10)) ?? 0,
  }));
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-muted">{todayLabel.toUpperCase()}</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Good morning, {user?.name?.split(/\s+/)[0] ?? "there"}</h1>
          <p className="mt-2 text-sm text-muted">A little context for how you&apos;re feeling today.</p>
        </div>
        <div className="rounded-lg border border-line bg-white px-3.5 py-2.5 text-xs font-medium text-muted">
          Latest health record <span className="ml-1 font-semibold text-ink">{latest ? latest.date.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }) : "None yet"}</span>
        </div>
      </div>

      {!user?.dailyMetrics.length && (
        <div className="mt-6 rounded-lg border border-teal-border bg-teal-soft px-4 py-3 text-xs leading-5 text-ink">
          No health data is available yet. Use <span className="font-semibold">Sync data</span> above after connecting Garmin Personal API in{" "}
          <a href="/dashboard/settings" className="font-semibold text-teal underline">Settings</a>.
        </div>
      )}

      <div className="mt-7 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <ReadinessCard
          score={readiness}
          hrvMs={latest?.hrvMs ?? null}
          sleepScore={latest?.sleepScore ?? null}
          bodyBattery={latest?.bodyBattery ?? null}
        />
        <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="text-xs font-medium text-muted">YOUR LAST 7 DAYS</div>
          <h2 className="mt-2 text-lg font-semibold tracking-tight">A week in signals</h2>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <SummaryMetric icon={<Footprints size={16} />} label="Daily steps" value={averageSteps == null ? "—" : `${Math.round(averageSteps).toLocaleString()}`} unit="avg / day" />
            <SummaryMetric icon={<Moon size={16} />} label="Sleep" value={averageSleep == null ? "—" : `${(averageSleep / 60).toFixed(1)}h`} unit="nightly avg" />
            <SummaryMetric icon={<HeartPulse size={16} />} label="HRV" value={averageHrv == null ? "—" : `${Math.round(averageHrv)}`} unit="ms average" />
            <SummaryMetric icon={<Activity size={16} />} label="Training" value={recentLoad?._sum.durationSeconds == null ? "—" : `${Math.round(recentLoad._sum.durationSeconds / 60)}`} unit="minutes" />
          </div>
          <p className="mt-4 text-[11px] leading-5 text-muted">Averages are descriptive signals, not medical advice.</p>
        </section>
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          <CorrelationExplorer data={correlationData} />
          <RecentActivity activities={user?.activities ?? []} />
        </div>
        <AnomalyAlerts alerts={user?.anomalyAlerts ?? []} />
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
