import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import { AnswerView } from "@/components/dashboard/experiments/answer-view";
import { DeleteExperiment } from "@/components/dashboard/experiments/delete-experiment";
import { RunningView } from "@/components/dashboard/experiments/running-view";
import { authOptions } from "@/lib/auth";
import { addDays, DEFAULT_TIME_ZONE, formatDateKey, localDateKey } from "@/lib/dates";
import { loadExperiments } from "@/lib/experiment-data";
import { answerExperiment, BEFORE_DAYS, lastDay } from "@/lib/experiments";
import { loadHistory } from "@/lib/history-data";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ExperimentPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const { id } = await params;
  const database = getPrisma();
  const user = await database.user.findUnique({ where: { id: session.user.id }, select: { timeZone: true } });
  const timeZone = user?.timeZone ?? DEFAULT_TIME_ZONE;
  const today = localDateKey(new Date(), timeZone);
  const experiments = await loadExperiments(database, session.user.id, today);
  const experiment = experiments.find((item) => item.id === id);
  if (!experiment) notFound();
  if (experiment.status === "running") return <RunningView experiment={experiment} today={today} />;
  if (experiment.status === "stopped") {
    return (
      <div>
        <h1 className="max-w-[20ch] break-words text-4xl font-semibold tracking-[-0.035em] sm:text-6xl">{experiment.change}</h1>
        <p className="mt-4 max-w-[60ch] text-lg leading-7 text-muted">You stopped this on {formatDateKey(experiment.stoppedOn!, { month: "long", day: "numeric", year: "numeric" })}, so it has no answer.</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href="/dashboard/experiments" className="font-semibold text-primary hover:underline">All experiments</Link>
          <DeleteExperiment id={experiment.id} />
        </div>
      </div>
    );
  }
  const { days, training } = await loadHistory(database, session.user.id, timeZone);
  const [from, to] = [addDays(experiment.startDate, -BEFORE_DAYS), lastDay(experiment)];
  const overlapping = experiments
    .filter((item) => item.id !== id && item.startDate <= to && (item.stoppedOn ?? lastDay(item)) >= from)
    .map((item) => item.change);
  return <AnswerView experiment={experiment} answer={answerExperiment(days, training, experiment)} overlapping={overlapping} />;
}
