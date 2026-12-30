import Link from "next/link";
import { getServerSession } from "next-auth";
import { RunningView } from "@/components/dashboard/experiments/running-view";
import { StartForm, type Draft } from "@/components/dashboard/experiments/start-form";
import { authOptions } from "@/lib/auth";
import { DEFAULT_TIME_ZONE, formatDateKey } from "@/lib/dates";
import { loadExperiments } from "@/lib/experiment-data";
import { answerExperiment, headline, lastDay, LENGTHS, MAX_CHANGE_LENGTH, MEASURES, neededChange, type Measure } from "@/lib/experiments";
import { loadHistory } from "@/lib/history-data";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const medium = (day: string) => formatDateKey(day, { month: "short", day: "numeric", year: "numeric" });

/** Values in the address only fill in the form; saving checks them again. */
function readDraft(query: Record<string, string | string[] | undefined>): Partial<Draft> {
  const { change, measure, hoped, days } = query;
  return {
    change: typeof change === "string" ? change.slice(0, MAX_CHANGE_LENGTH) : undefined,
    measure: MEASURES.find((item) => item === measure),
    hoped: hoped === "up" || hoped === "down" ? hoped : undefined,
    days: LENGTHS.find((item) => String(item) === days),
  };
}

export default async function ExperimentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const database = getPrisma();
  const user = await database.user.findUnique({ where: { id: session.user.id }, select: { timeZone: true } });
  const [{ today, days, training }, query] = await Promise.all([
    loadHistory(database, session.user.id, user?.timeZone ?? DEFAULT_TIME_ZONE),
    searchParams,
  ]);
  const experiments = await loadExperiments(database, session.user.id, today);
  const running = experiments.find(({ status }) => status === "running");
  const showForm = !running || query.new !== undefined;
  const earlier = experiments.filter((item) => item !== running);
  const needed = Object.fromEntries(MEASURES.map((measure) => [
    measure, Object.fromEntries(LENGTHS.map((length) => [length, showForm ? neededChange(days, measure, length, today) : null])),
  ])) as Record<Measure, Record<number, number | null>>;

  return (
    <div className="space-y-10 sm:space-y-14">
      {showForm ? (
        <div>
          <h1 className="max-w-[18ch] text-4xl font-semibold tracking-[-0.035em] sm:text-6xl">You changed something. Did it work?</h1>
          <p className="mb-8 mt-4 max-w-[60ch] text-lg leading-7 text-muted">Change one thing, choose the one reading you expect to move, and compare it with your own past.</p>
          <StartForm key={JSON.stringify(query)} today={today} needed={needed} draft={readDraft(query)} running={Boolean(running)} />
        </div>
      ) : <RunningView key={running.id} experiment={running} today={today} />}
      {(earlier.length > 0 || running) && (
        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{earlier.length ? "Your earlier experiments" : "Changed something before?"}</h2>
            {running && (showForm
              ? <Link href="/dashboard/experiments" className="font-semibold text-primary hover:underline">Back to the running one</Link>
              : <Link href="/dashboard/experiments?new=1" className="font-semibold text-primary hover:underline">Look back at an earlier change</Link>)}
          </div>
          {earlier.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2">
              {earlier.map((item) => (
                <li key={item.id}>
                  <Link href={`/dashboard/experiments/${item.id}`} className="lift panel block h-full p-5 sm:p-6">
                    <span className="block break-words text-sm text-muted">{item.change}</span>
                    <span className="mt-1 block text-xl font-semibold tracking-tight">
                      {item.status === "stopped" ? "Stopped early, so no answer." : headline(item.measure, item.hoped, answerExperiment(days, training, item).direction)}
                    </span>
                    <span className="mt-2 block text-sm text-muted">{medium(item.startDate)} to {medium(item.stoppedOn ?? lastDay(item))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
