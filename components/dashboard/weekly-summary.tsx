import { AppAnchor, AppLink } from "@/components/dashboard/app-link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AskLink } from "@/components/dashboard/assistant/ask-link";
import { SIGNAL_MOODS } from "@/components/dashboard/day-readings";
import { SetMood } from "@/components/visual/backdrop";
import { RangeBar } from "@/components/visual/range-bar";
import { formatDateKey } from "@/lib/dates";
import { formatGuideValue, formatUsualRange, GUIDE_SIGNALS, guideLink, isFavourable, READ_TOGETHER_LINK } from "@/lib/guide";
import type { GuidanceProfile } from "@/lib/profile";
import type { Outlook, WeeklySummary, WeekSignal } from "@/lib/weekly";
import { goalText, hours, plural, trainingText } from "@/lib/weekly-text";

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

export function WeeklySummaryView({
  summary,
  alerts,
  profile,
  previousWeek,
  nextWeek,
  assistant,
}: {
  summary: WeeklySummary;
  alerts: Array<{ id: string; title: string; date: string }>;
  profile: GuidanceProfile & { ageYears: number | null };
  previousWeek: string | null;
  nextWeek: string | null;
  /** Whether this account may use the assistant. */
  assistant: boolean;
}) {
  const headline = headlines[summary.outlook];
  const goal = goalText(summary, profile);
  const { shortNights } = summary;
  const heartShift = summary.signals.some(({ key, shift }) =>
    (key === "hrvMs" || key === "restingHeartRateBpm") && shift && isFavourable(shift, key) === false);
  return (
    <div className="space-y-5 sm:space-y-6">
      <SetMood mood="sleep" />
      <header className="grid items-end gap-6 pb-2 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <p className="text-sm font-medium text-muted">
            Monday {formatDateKey(summary.start)} to Sunday {formatDateKey(summary.end, { month: "short", day: "numeric", year: "numeric" })}
          </p>
          <h1 className="mt-4 max-w-4xl text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.04em]">{headline.title}</h1>
          <p className="mt-4 max-w-2xl text-[17px] leading-7 text-muted">{headline.detail}</p>
          <AppAnchor href={READ_TOGETHER_LINK} className="mt-3 inline-block text-sm font-semibold text-primary hover:underline">How to read these signals together</AppAnchor>
          {assistant && <div className="mt-5"><AskLink question={`What stands out in my week from ${formatDateKey(summary.start)} to ${formatDateKey(summary.end)}, and what should I do next?`}>Ask about this week</AskLink></div>}
        </div>
        <nav aria-label="Choose a week" className="flex gap-2 text-sm font-medium">
          {previousWeek && <WeekLink week={previousWeek}><ArrowLeft size={16} aria-hidden="true" /> Earlier week</WeekLink>}
          {nextWeek && <WeekLink week={nextWeek}>Later week <ArrowRight size={16} aria-hidden="true" /></WeekLink>}
        </nav>
      </header>

      <section aria-labelledby="signals">
        <h2 id="signals" className="text-2xl font-semibold tracking-tight">Your signals against your usual</h2>
        <p className="mt-1 text-sm text-muted">Weekly averages, compared with the 60 days before this week.</p>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-6 [&>li]:lg:col-span-2 [&>li:nth-child(n+4)]:lg:col-span-3">
          {summary.signals.map((signal, index) => <SignalTile key={signal.key} signal={signal} delay={index * 60} />)}
        </ul>
        {profile.sex === "female" && heartShift && (
          <p className="mt-4 text-xs leading-5 text-muted">
            If you have a natural menstrual cycle, a higher resting heart rate and lower HRV are common in the days before a period.
          </p>
        )}
      </section>

      <div className="grid gap-5 sm:gap-6 lg:grid-cols-3">
        <section className="panel p-5 sm:p-7">
          <h2 className="text-xl font-semibold tracking-tight">Training</h2>
          <TrainingBar minutes={summary.training.minutes} usual={summary.training.usualMinutes} />
          <p className="mt-4 text-sm leading-6">{trainingText(summary)}</p>
          <AppLink href="/dashboard/activities" className="mt-3 inline-block text-sm font-semibold text-primary hover:underline">Open Training</AppLink>
        </section>
        <section className="panel p-5 sm:p-7">
          <h2 className="text-xl font-semibold tracking-tight">For your goal</h2>
          <p className="mt-3 text-sm leading-6">
            {goal ?? <>Choose a main goal in <AppLink href="/dashboard/settings#profile" className="font-medium text-primary underline underline-offset-2">Settings</AppLink> and this part will focus on it.</>}
          </p>
          {shortNights && profile.goal !== "sleep" && (
            <p className="mt-3 text-sm leading-6 text-muted">
              {shortNights.nights} of {plural(shortNights.of, "recorded night")} were shorter than {hours(shortNights.minimumMinutes)}, the minimum recommended for your age.
            </p>
          )}
        </section>
        <section className="panel p-5 sm:p-7">
          <h2 className="text-xl font-semibold tracking-tight">Alerts that began this week</h2>
          {alerts.length ? (
            <ul className="mt-3 space-y-2 text-sm leading-6">
              {alerts.map((alert) => <li key={alert.id}><AppLink href={`/dashboard/calendar?d=${alert.date}`} className="block rounded-2xl bg-warning-soft px-4 py-3 font-medium text-warning hover:underline">{alert.title} <span className="font-normal">({formatDateKey(alert.date)})</span></AppLink></li>)}
            </ul>
          ) : <p className="mt-3 text-sm leading-6 text-muted">None.</p>}
        </section>
      </div>

      <p className="max-w-prose text-xs leading-5 text-muted">
        Fixed rules write this summary, so the same data always gives the same text. No AI is involved, and it is not medical advice.
      </p>
    </div>
  );
}

function WeekLink({ week, children }: { week: string; children: React.ReactNode }) {
  return (
    <AppLink href={`/dashboard/weekly?week=${week}`} className="flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-5 transition-colors hover:border-ink">
      {children}
    </AppLink>
  );
}

function TrainingBar({ minutes, usual }: { minutes: number; usual: number | null }) {
  const most = Math.max(minutes, usual ?? 0, 1);
  return (
    <div className="mt-3">
      <div className="text-4xl font-semibold tabular-nums tracking-[-0.04em]">{hours(minutes)}</div>
      <div className="relative mt-3 h-3 rounded-full bg-line/50" aria-hidden="true">
        <span className="absolute inset-y-0 left-0 rounded-full bg-move" style={{ width: `${(minutes / most) * 100}%` }} />
        {usual !== null && <span className="absolute -inset-y-1.5 w-1 -translate-x-full rounded-full bg-ink" style={{ left: `${(usual / most) * 100}%` }} />}
      </div>
      {usual !== null && <p className="mt-2.5 text-xs text-muted">The mark is your usual week, {hours(usual)}.</p>}
    </div>
  );
}

function SignalTile({ signal: { key, average, usual, shift }, delay }: { signal: WeekSignal; delay: number }) {
  const text = shift === "usual" ? "Close to usual" : shift === "higher" ? "Higher than usual" : shift === "lower" ? "Lower than usual" : average ? "Learning your usual" : "Too few readings";
  const range = usual ? `Usually ${formatUsualRange(usual, key)}` : "Not enough earlier readings";
  return (
    <li className="rise panel p-5 sm:p-6" style={{ animationDelay: `${delay}ms` }}>
      <AppAnchor href={guideLink(key)} className="text-sm font-medium text-muted hover:text-ink hover:underline">{GUIDE_SIGNALS[key].label}</AppAnchor>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-3xl font-semibold tabular-nums tracking-tight">{average ? formatGuideValue(average.value, key) : "—"}</span>
        <span className="text-sm font-medium">{shift === "higher" ? "↑ " : shift === "lower" ? "↓ " : ""}{text}</span>
      </div>
      {usual && <div className="mt-5"><RangeBar value={average?.value ?? null} low={usual.low} high={Math.min(usual.high, GUIDE_SIGNALS[key].plausible[1])} color={SIGNAL_MOODS[key]} label={`${text}. ${range}`} /></div>}
      <p className="mt-3 text-xs leading-5 text-muted">{range}{average && ` · ${plural(average.readings, "day")} this week`}</p>
    </li>
  );
}
