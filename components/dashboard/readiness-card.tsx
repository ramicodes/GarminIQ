import { formatReading, SIGNALS, type SignalKey } from "@/lib/baseline";
import { guideLink } from "@/lib/guide";
import { TYPICAL_SCORE, type Readiness, type ReadinessPart } from "@/lib/readiness";

function readinessLabel(readiness: Readiness) {
  if (readiness.status === "learning") return "Learning your normal";
  if (readiness.status === "missing") return "Not enough data";
  if (readiness.score >= 85) return "Better than your usual";
  if (readiness.score >= 60) return "Close to your usual";
  if (readiness.score >= 45) return "Below your usual";
  return "Well below your usual";
}

function explanation(readiness: Readiness) {
  if (readiness.status === "learning") {
    return `Readiness compares you with your own past 60 days. It has ${readiness.readings} of the ${readiness.needed} nights with HRV and a sleep score that it needs.`;
  }
  if (readiness.status === "missing") {
    const names = readiness.missing.map((key: SignalKey) => (key === "hrvMs" ? "HRV" : "a sleep score")).join(" or ");
    return `There is no usable reading of ${names} for last night. Sync Garmin once your watch has uploaded it.`;
  }
  return `A typical day for you scores ${TYPICAL_SCORE}. The points below show what moved today's score.`;
}

export function ReadinessCard({ readiness }: { readiness: Readiness }) {
  const score = readiness.status === "scored" ? readiness.score : null;
  const circumference = 2 * Math.PI * 43;
  return (
    <section className="rounded-xl border border-teal-border bg-teal-soft p-6 text-ink shadow-card sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-teal">Morning readiness</div>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">{readinessLabel(readiness)}</h2>
          <p className="mt-2 max-w-[380px] text-sm leading-6 text-muted">{explanation(readiness)}</p>
        </div>
        <div className="relative grid size-[104px] shrink-0 place-items-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r="43" fill="none" stroke="#a7d6d0" strokeWidth="7" />
            {score !== null && <circle
              cx="50"
              cy="50"
              r="43"
              fill="none"
              stroke="#086b68"
              strokeLinecap="round"
              strokeWidth="7"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - score / 100)}
            />}
          </svg>
          <span className="text-3xl font-semibold tabular-nums text-teal">{score ?? "—"}</span>
        </div>
      </div>
      <dl className="mt-6 divide-y divide-teal-border border-t border-teal-border">
        {readiness.parts.map((part) => <Signal key={part.key} part={part} scored={score !== null} />)}
      </dl>
      <p className="mt-3 text-[11px] leading-5 text-muted">
        Select a signal to see what it means. Your usual range covers most of your past 60 days. This compares you with yourself; it is not medical advice.
      </p>
    </section>
  );
}

function Signal({ part, scored }: { part: ReadinessPart; scored: boolean }) {
  const { key, value, baseline, points } = part;
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <dt className="text-xs font-semibold">
          <a href={guideLink(key)} className="underline decoration-teal/40 underline-offset-2 hover:decoration-teal">{SIGNALS[key].label}</a>
        </dt>
        <dd className="mt-0.5 text-[11px] leading-5 text-muted">
          {baseline
            ? `Usually ${formatReading(baseline.low, key)} to ${formatReading(Math.min(baseline.high, SIGNALS[key].plausible[1]), key)} · ${baseline.readings} readings`
            : "Not enough readings for your usual range yet"}
        </dd>
      </div>
      <dd className="shrink-0 text-right">
        <div className="text-sm font-semibold tabular-nums">{value === null ? "No reading" : formatReading(value, key)}</div>
        {scored && (
          <div className="mt-0.5 text-[11px] tabular-nums text-muted">
            {points === null ? "not used" : points === 0 ? "no change" : `${points > 0 ? "+" : "−"}${Math.abs(points)} ${Math.abs(points) === 1 ? "point" : "points"}`}
          </div>
        )}
      </dd>
    </div>
  );
}
