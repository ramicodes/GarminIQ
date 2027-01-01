import { AppLink } from "@/components/dashboard/app-link";
import { AnswerChart, PastShifts } from "@/components/dashboard/experiments/answer-chart";
import { DeleteExperiment } from "@/components/dashboard/experiments/delete-experiment";
import { KeptDays } from "@/components/dashboard/experiments/kept-days";
import { pill } from "@/components/dashboard/experiments/request";
import { TREND_MOODS } from "@/components/dashboard/day-readings";
import { SetMood } from "@/components/visual/backdrop";
import { SIGNAL_TEXT } from "@/components/visual/range-bar";
import { lastDays } from "@/lib/dates";
import type { StoredExperiment } from "@/lib/experiment-data";
import { answerDay, formatAverage, formatShift, headline, lastDay, measureName, MIN_PAST, type Answer } from "@/lib/experiments";
import { formatGuideValue, GUIDE_SIGNALS } from "@/lib/guide";

const minutes = (value: number) => formatGuideValue(value, "sleepDurationMin");
const PREFIX = "Stopped: ";

export function AnswerView({ experiment, answer, overlapping }: { experiment: StoredExperiment; answer: Answer; overlapping: string[] }) {
  const { measure, hoped, change, checkIns } = experiment;
  const { direction, before, during, readings, past, asLarge } = answer;
  const color = SIGNAL_TEXT[TREND_MOODS[measure]];
  const judged = direction !== "few" && before !== null && during !== null;
  const shift = judged ? during - before : null;
  const size = shift === null ? "" : `${formatShift(shift, measure)} ${measure === "sleepDurationMin" ? (shift < 0 ? "less" : "more") : shift < 0 ? "lower" : "higher"}`;
  const kept = checkIns.filter((item) => item.kept).length;
  const lookedBack = experiment.addedOn >= answerDay(experiment);
  const next = (over: Record<string, string>) => `/dashboard/experiments?${new URLSearchParams({ new: "1", change, measure, hoped, days: String(experiment.days), ...over })}`;
  const follow = !judged
    ? { title: "Run it again?", text: "Wear the watch day and night next time, and the question can be answered.", href: next({}), action: "Run it again" }
    : direction === "none"
      ? { title: "What now?", text: "A small effect may still be hiding in your usual swings. Keep the habit if you like it, or test something else.", href: "/dashboard/experiments?new=1", action: "Test something else" }
      : {
        title: "Want to be surer?",
        text: `Go back to how things were for ${experiment.days / 7} weeks. If your ${measureName(measure)} goes back too, the link is much more convincing.`,
        href: next({ change: change.startsWith(PREFIX) ? change.slice(PREFIX.length) : `${PREFIX}${change}`.slice(0, 80), hoped: direction === "up" ? "down" : "up" }),
        action: "Test it in reverse",
      };
  const chance = past.length < MIN_PAST
    ? "Your history is too short to see how often a shift like this happens by itself, so this answer rests on your usual day-to-day swings alone."
    : !judged
      ? `These are the shifts at ${past.length} earlier points in your history. With so few readings, this experiment isn't placed among them.`
      : `The same comparison was made at ${past.length} earlier points in your history. ${asLarge ? `Your ${measureName(measure)} shifted at least this much ${asLarge} ${asLarge === 1 ? "time" : "times"}.` : `Your ${measureName(measure)} never shifted this much.`}`;

  return (
    <div className="space-y-5 sm:space-y-6">
      <SetMood mood={TREND_MOODS[measure]} />
      <header className="pb-2">
        <h1 className="max-w-[20ch] text-4xl font-semibold tracking-[-0.035em] sm:text-6xl">{headline(measure, hoped, direction)}</h1>
        <p className="mt-4 max-w-[62ch] break-words text-lg leading-7 text-muted">
          <span className="font-medium text-ink">{change}.</span>{" "}
          {!judged
            ? readings.before < 14
              ? `Only ${readings.before} of the 28 days before have a reading, and an answer needs at least 14.`
              : readings.during < readings.needed
                ? `Only ${readings.during} of the ${experiment.days} days have a reading, and an answer needs at least ${readings.needed}. Cadurel won't guess.`
                : "There isn't enough history from before the start to know your usual swings."
            : direction === "none"
              ? `Your average was ${size}. Your ${measureName(measure)} often shifts that much without any change.`
              : `Your average was ${size}. That is a bigger shift than your ${measureName(measure)} usually makes by itself.`}
        </p>
      </header>

      <section aria-label="Day by day" className="panel p-5 sm:p-8">
        <dl className="mb-4 flex flex-wrap gap-x-10 gap-y-3">
          <div><dt className="text-sm text-muted">Four weeks before</dt><dd className="text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">{before === null ? "No readings" : formatAverage(before, measure)}</dd></div>
          <div><dt className="text-sm text-muted">{judged ? "During the experiment" : "During, with what was recorded"}</dt><dd className={`text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl ${color}`}>{during === null ? "No readings" : formatAverage(during, measure)}</dd></div>
        </dl>
        <AnswerChart answer={answer} measure={measure} change={change} color={color} checkIns={checkIns} />
      </section>

      <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
        <section className="panel p-5 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">Could it be chance?</h2>
          <p className="mt-2 leading-7 text-muted">{chance}</p>
          {past.length >= MIN_PAST && <PastShifts past={past} shift={shift} label={`This time, ${shift !== null && shift < 0 ? "−" : "+"}${shift === null ? "" : formatShift(shift, measure)}`} color={color} description={chance} />}
        </section>
        <section className="panel p-5 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">What else moved?</h2>
          <ul className="mt-3 divide-y divide-line">
            {answer.others.map((other) => (
              <Row
                key={other.key} label={GUIDE_SIGNALS[other.key].label} values={`${formatAverage(other.before, other.key)} to ${formatAverage(other.during, other.key)}`}
                note={other.direction === null ? "Too little history to compare" : other.direction === "none" ? "Within your usual swings" : "More than your usual swings"}
              />
            ))}
            {answer.training && <Row label="Weekly training" values={`${minutes(answer.training.before)} to ${minutes(answer.training.during)}`} note="Average time a week" />}
          </ul>
          <p className="mt-3 text-sm leading-6 text-muted">Your watch can&apos;t see everything, such as work, travel or illness. This shows what happened together, not proof of the cause.</p>
        </section>
        <section className="panel p-5 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">{checkIns.length ? `You kept to it on ${kept} of ${checkIns.length} checked days` : "No check-ins"}</h2>
          {checkIns.length > 0 && <div className="mt-5"><KeptDays days={lastDays(lastDay(experiment), experiment.days)} checkIns={checkIns} color={color} /></div>}
          <p className="mt-4 text-sm leading-6 text-muted">{checkIns.length ? "Filled: kept to it. Outlined: missed. Grey: no check-in." : "The answer covers every day of the period, whether or not you kept to the change."}</p>
          {lookedBack && <p className="mt-3 text-sm leading-6 text-muted">You looked back at this one. Picking a change after seeing how things went makes a chance result more likely, so hold it more loosely.</p>}
          {overlapping.length > 0 && <p className="mt-3 break-words text-sm leading-6 text-muted">These weeks, or the four before them, also include {overlapping.map((name) => `“${name}”`).join(", ")}.</p>}
        </section>
        <section className="panel p-5 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">{follow.title}</h2>
          <p className="mt-2 leading-7 text-muted">{follow.text}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <AppLink href={follow.href} className={`${pill} bg-primary text-on-primary hover:bg-primary/90`}>{follow.action}</AppLink>
            <DeleteExperiment id={experiment.id} />
          </div>
        </section>
      </div>
    </div>
  );
}

function Row({ label, values, note }: { label: string; values: string; note: string }) {
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="font-semibold">{label}</span><span className="tabular-nums">{values}</span></div>
      <span className="text-sm text-muted">{note}</span>
    </li>
  );
}
