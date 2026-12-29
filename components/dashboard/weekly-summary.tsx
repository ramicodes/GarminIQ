import { ArrowLeft, ArrowRight } from "lucide-react";
import { formatDateKey } from "@/lib/dates";
import { formatGuideValue, formatUsualRange, GUIDE_SIGNALS, guideLink, isFavourable, READ_TOGETHER_LINK } from "@/lib/guide";
import type { GuidanceProfile } from "@/lib/profile";
import { TRAINING_WEEKS, type Outlook, type WeeklySummary, type WeekSignal } from "@/lib/weekly";

const headlines: Record<Outlook, { title: string; detail: string }> = {
  "not-enough-data": {
    title: "Not enough data to compare this week",
    detail: "A comparison needs at least four nights this week and 21 in the 60 days before it, for two or more of HRV, resting heart rate and sleep.",
  },
  below: {
    title: "Recovery signals were below your usual",
    detail: "At least two of HRV, resting heart rate and sleep moved in the unfavourable direction. Signals that agree say more than one alone.",
  },
  above: {
    title: "Recovery signals were better than your usual",
    detail: "At least two of HRV, resting heart rate and sleep moved in the favourable direction, and none moved the other way.",
  },
  "one-below": {
    title: "Mostly usual, with one signal to watch",
    detail: "One of HRV, resting heart rate and sleep was on the unfavourable side. On its own that is often ordinary variation.",
  },
  mixed: {
    title: "A mixed week",
    detail: "Some recovery signals were better than your usual and others were not, so together they give no clear direction.",
  },
  usual: {
    title: "A week close to your usual",
    detail: "HRV, resting heart rate and sleep were not clearly below your own usual.",
  },
};

const hours = (minutes: number) => {
  const total = Math.round(minutes);
  return total < 60 ? `${total} min` : `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`;
};
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function trainingText({ training }: WeeklySummary) {
  if (!training.sessions) {
    return training.usualMinutes !== null && training.usualMinutes >= 1
      ? `No workouts were recorded. Your average over the ${TRAINING_WEEKS} weeks before was ${hours(training.usualMinutes)} a week.`
      : "No workouts were recorded.";
  }
  const base = `${plural(training.sessions, "workout")}, ${hours(training.minutes)} in total.`;
  if (training.usualMinutes === null) return `${base} There are too few earlier weeks to compare with.`;
  const comparison = training.change === "more" ? "clearly more than" : training.change === "less" ? "clearly less than" : "similar to";
  return `${base} That is ${comparison} your average of ${hours(training.usualMinutes)} a week over the ${TRAINING_WEEKS} weeks before.`;
}

/** One paragraph chosen by the person's goal. */
function goalText(summary: WeeklySummary, profile: GuidanceProfile & { ageYears: number | null }) {
  const { training, shortNights, outlook } = summary;
  if (profile.goal === "endurance") {
    const longest = training.longest ? `Your longest session was ${hours(training.longest.minutes)} (${training.longest.type}). ` : "";
    if (training.change === "more" && outlook === "below") return `${longest}Training was up while recovery signals were down. That doesn't prove one caused the other, but a few easier days is a reasonable choice.`;
    if (training.change === "more") return `${longest}Training was up and your recovery signals don't clearly argue against it. See whether that still holds next week.`;
    if (training.change === "less") return `${longest}This was a lighter week than usual. If that wasn't planned, build back up gradually.`;
    if (training.change === null) return `${longest}There are too few earlier weeks to say whether this was more or less than usual.`;
    return `${longest}Training was close to your usual, so nothing here points to a change.`;
  }
  if (profile.goal === "strength") {
    return `Strength work was recorded on ${plural(training.strengthDays, "day")}. CDC recommends muscle-strengthening on 2 or more days a week. Only workouts whose Garmin type mentions strength, weights or resistance are counted.`;
  }
  if (profile.goal === "sleep") {
    if (!shortNights) return "Add your age in the Metric guide to compare your nights with the recommendation for your age.";
    return shortNights.nights === 0
      ? `Every recorded night reached ${hours(shortNights.minimumMinutes)}, the minimum recommended for your age.`
      : `${shortNights.nights} of ${plural(shortNights.of, "recorded night")} were shorter than ${hours(shortNights.minimumMinutes)}, the minimum recommended for your age.`;
  }
  if (profile.goal === "health") {
    return profile.ageYears !== null && profile.ageYears < 18
      ? "CDC recommends 60 minutes or more of moderate-to-vigorous activity every day at your age. Recorded workouts are only part of that."
      : `You recorded ${hours(training.minutes)} of workouts. CDC recommends at least 150 minutes of moderate activity a week, or 75 minutes of vigorous activity, plus strength work on 2 days. Recorded time doesn't show intensity, and brisk walking counts even if you didn't record it.`;
  }
  return null;
}

export function WeeklySummaryView({
  summary,
  alerts,
  profile,
  previousWeek,
  nextWeek,
}: {
  summary: WeeklySummary;
  alerts: Array<{ id: string; title: string; date: string }>;
  profile: GuidanceProfile & { ageYears: number | null };
  previousWeek: string | null;
  nextWeek: string | null;
}) {
  const headline = headlines[summary.outlook];
  const goal = goalText(summary, profile);
  const { shortNights } = summary;
  const heartShift = summary.signals.some(({ key, shift }) =>
    (key === "hrvMs" || key === "restingHeartRateBpm") && shift && isFavourable(shift, key) === false);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Weekly summary</h1>
          <p className="mt-2 text-sm text-muted">
            Monday {formatDateKey(summary.start)} to Sunday {formatDateKey(summary.end, { month: "short", day: "numeric", year: "numeric" })}
          </p>
        </div>
        <nav aria-label="Choose a week" className="flex gap-2 text-xs font-semibold">
          {previousWeek && <WeekLink week={previousWeek}><ArrowLeft size={14} aria-hidden="true" /> Earlier week</WeekLink>}
          {nextWeek && <WeekLink week={nextWeek}>Later week <ArrowRight size={14} aria-hidden="true" /></WeekLink>}
        </nav>
      </header>

      <section className="rounded-xl border border-teal-border bg-teal-soft p-5 sm:p-6">
        <h2 className="text-xl font-semibold tracking-tight">{headline.title}</h2>
        <p className="mt-2 max-w-prose text-sm leading-6">{headline.detail}</p>
        <a href={READ_TOGETHER_LINK} className="mt-2 inline-block text-xs font-medium text-teal underline underline-offset-2">How to read these signals together</a>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[1.4fr_1fr]">
        <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
          <h2 className="text-lg font-semibold tracking-tight">Your signals against your usual</h2>
          <p className="mt-1 text-xs leading-5 text-muted">Weekly averages, compared with the 60 days before this week.</p>
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {summary.signals.map((signal) => <SignalRow key={signal.key} signal={signal} />)}
          </ul>
          {profile.sex === "female" && heartShift && (
            <p className="mt-4 text-xs leading-5 text-muted">
              If you have a natural menstrual cycle, a higher resting heart rate and lower HRV are common in the days before a period.
            </p>
          )}
        </section>

        <div className="space-y-5">
          <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
            <h2 className="text-lg font-semibold tracking-tight">Training</h2>
            <p className="mt-2 text-sm leading-6">{trainingText(summary)}</p>
          </section>
          <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
            <h2 className="text-lg font-semibold tracking-tight">For your goal</h2>
            <p className="mt-2 text-sm leading-6">
              {goal ?? <>Choose a main goal in the <a href="/dashboard/metrics" className="font-medium text-teal underline underline-offset-2">Metric guide</a> and this part will focus on it.</>}
            </p>
            {shortNights && profile.goal !== "sleep" && (
              <p className="mt-3 text-sm leading-6 text-muted">
                {shortNights.nights} of {plural(shortNights.of, "recorded night")} were shorter than {hours(shortNights.minimumMinutes)}, the minimum recommended for your age.
              </p>
            )}
          </section>
          <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
            <h2 className="text-lg font-semibold tracking-tight">Alerts that began this week</h2>
            {alerts.length ? (
              <ul className="mt-2 space-y-1.5 text-sm leading-6">
                {alerts.map((alert) => <li key={alert.id}>{alert.title} <span className="text-xs text-muted">({formatDateKey(alert.date)})</span></li>)}
              </ul>
            ) : <p className="mt-2 text-sm leading-6 text-muted">None.</p>}
          </section>
        </div>
      </div>

      <p className="max-w-prose text-xs leading-5 text-muted">
        Fixed rules write this summary, so the same data always gives the same text. No AI is involved, and it is not medical advice.
      </p>
    </div>
  );
}

function WeekLink({ week, children }: { week: string; children: React.ReactNode }) {
  return (
    <a href={`/dashboard/weekly?week=${week}`} className="flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 hover:border-teal hover:text-teal">
      {children}
    </a>
  );
}

function SignalRow({ signal: { key, average, usual, shift } }: { signal: WeekSignal }) {
  const favourable = shift ? isFavourable(shift, key) : null;
  const text = shift === "usual" ? "Close to usual" : shift === "higher" ? "Higher than usual" : shift === "lower" ? "Lower than usual" : average ? "Learning your usual" : "Too few readings";
  const style = favourable === false ? "bg-warning-soft text-warning" : favourable ? "bg-teal-soft text-teal" : "bg-canvas text-muted";
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5">
      <div className="min-w-0">
        <a href={guideLink(key)} className="text-sm font-semibold underline decoration-teal/40 underline-offset-2 hover:decoration-teal">{GUIDE_SIGNALS[key].label}</a>
        <p className="mt-0.5 text-[11px] leading-5 text-muted">
          {usual ? `Usually ${formatUsualRange(usual, key)}` : "Not enough earlier readings"}
          {average && ` · ${plural(average.readings, "day")} this week`}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold tabular-nums">{average ? formatGuideValue(average.value, key) : "—"}</span>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${style}`}>{text}</span>
      </div>
    </li>
  );
}
