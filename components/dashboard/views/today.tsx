import { AppLink } from "@/components/dashboard/app-link";
import { AnomalyAlerts } from "@/components/dashboard/anomaly-alerts";
import { AskLink } from "@/components/dashboard/assistant/ask-link";
import { TodayCard } from "@/components/dashboard/experiments/today-card";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { PatternExplorer } from "@/components/dashboard/today/pattern-explorer";
import { TodayHero } from "@/components/dashboard/today/today-hero";
import { TrainingYear } from "@/components/dashboard/today/training-year";
import { WeekTiles } from "@/components/dashboard/today/week-tiles";
import { dateFromKey, formatDateKey, greetingFor, localDateKey } from "@/lib/dates";
import { loadExperiments } from "@/lib/experiment-data";
import { lastDay } from "@/lib/experiments";
import { loadOverview } from "@/lib/overview";
import type { Viewer } from "@/lib/viewer";

export async function TodayView({ viewer, greeting }: { viewer: Viewer; greeting?: string }) {
  const { database, userId } = viewer;
  const user = await database.user.findUnique({
    where: { id: userId },
    select: { name: true, timeZone: true },
  });
  if (!user) return null;
  const now = new Date();
  const today = localDateKey(now, user.timeZone);
  const [overview, experiments] = await Promise.all([
    loadOverview(database, userId, user.timeZone, now),
    loadExperiments(database, userId, today),
  ]);
  const running = experiments.find(({ status }) => status === "running");
  const checkIn = running?.checkIns.find(({ date }) => date === today);
  const { averageSteps, averageSleepMin, averageHrvMs, averageRestingHeartRate, trainingMinutes } = overview;
  const todayLabel = formatDateKey(overview.today, { weekday: "long", month: "long", day: "numeric" });
  const firstName = user.name?.split(/\s+/)[0];
  return (
    <div className="space-y-5 sm:space-y-6">
      {!overview.latestDate && (
        <p className="rounded-card bg-primary-soft px-5 py-4 text-sm leading-6">
          No health data yet. Connect your data in <AppLink href="/dashboard/settings" className="font-semibold text-primary underline">Settings</AppLink>, then press Sync.
        </p>
      )}
      <TodayHero
        greeting={greeting ?? `${greetingFor(now, user.timeZone)}${firstName ? `, ${firstName}` : ""}`}
        dateLabel={todayLabel}
        readiness={overview.readiness}
        history={overview.history}
      />
      {overview.latestDate && viewer.assistant && <AskLink question="What does today's score mean for my training today?">Ask what to do today</AskLink>}

      {/* On the last night there is nothing left to check in, only the answer to wait for. */}
      {(!running || today <= lastDay(running)) && (
        <TodayCard
          key={running?.id}
          experiment={running ? {
            id: running.id, change: running.change, days: running.days, date: today, kept: checkIn?.kept ?? null, notes: checkIn?.notes ?? [],
            day: Math.round((dateFromKey(today).getTime() - dateFromKey(running.startDate).getTime()) / 86_400_000) + 1,
          } : null}
        />
      )}

      <section className="pt-8 sm:pt-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your last seven days</h2>
          <AppLink href="/dashboard/weekly" className="text-sm font-semibold text-primary hover:underline">Last week against your usual</AppLink>
        </div>
        <WeekTiles week={overview.week} averages={{ steps: averageSteps, sleepDurationMin: averageSleepMin, hrvMs: averageHrvMs, restingHeartRateBpm: averageRestingHeartRate, trainingMinutes }} heart={overview.readiness.kind === "recovery" ? "restingHeartRateBpm" : "hrvMs"} />
      </section>

      <PatternExplorer relationships={overview.relationships} />
      <TrainingYear days={overview.trainingYear} />

      <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-2">
        <RecentActivity activities={overview.recentActivities} timeZone={user.timeZone} />
        <AnomalyAlerts alerts={overview.alerts} checkedThrough={overview.alertsCheckedThrough} />
      </div>
      {overview.latestDate && <p className="text-xs text-muted">Latest health record: {formatDateKey(overview.latestDate)}</p>}
    </div>
  );
}
