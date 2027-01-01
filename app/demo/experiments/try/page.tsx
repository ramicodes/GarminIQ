import { redirect } from "next/navigation";
import { AnswerView } from "@/components/dashboard/experiments/answer-view";
import { DEMO_TIME_ZONE } from "@/lib/demo/data";
import { demoViewer } from "@/lib/demo/viewer";
import { answerDay, answerExperiment, validateExperiment } from "@/lib/experiments";
import { loadHistory } from "@/lib/history-data";

export const dynamic = "force-dynamic";

/** The answer to an experiment a visitor looked back at. It comes from the address, because the demo stores nothing. */
export default async function DemoTryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const { database, userId } = demoViewer();
  const { today, days, training } = await loadHistory(database, userId, DEMO_TIME_ZONE);
  const checked = validateExperiment({ ...query, days: Number(query.days) }, today);
  if (!checked.ok || today < answerDay(checked.value)) redirect("/demo/experiments?new=1");
  const plan = { ...checked.value, stoppedOn: null };
  return (
    <AnswerView
      experiment={{ ...plan, id: "try", addedOn: today, status: "answered", checkIns: [] }}
      answer={answerExperiment(days, training, plan)}
      overlapping={[]}
    />
  );
}
