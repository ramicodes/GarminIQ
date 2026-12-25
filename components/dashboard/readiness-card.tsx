import { Battery, Moon, TrendingUp } from "lucide-react";

interface ReadinessCardProps {
  score: number | null;
  hrvMs: number | null;
  sleepScore: number | null;
  bodyBattery: number | null;
}

function readinessLabel(score: number | null) {
  if (score === null) return "Not enough data";
  if (score >= 75) return "Ready to go";
  if (score >= 55) return "Take it steady";
  return "Prioritize recovery";
}

export function ReadinessCard({ score, hrvMs, sleepScore, bodyBattery }: ReadinessCardProps) {
  const circumference = 2 * Math.PI * 43;
  return (
    <section className="rounded-xl border border-teal-border bg-teal-soft p-6 text-ink shadow-card sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-teal">Morning readiness</div>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">{readinessLabel(score)}</h2>
          <p className="mt-2 max-w-[340px] text-sm leading-6 text-muted">
            {score === null
              ? "Readiness needs last night's sleep score and HRV. Sync Garmin once your watch has uploaded them."
              : "A daily snapshot based on sleep, heart-rate variability, and recovery signals."}
          </p>
        </div>
        <div className="relative grid size-[104px] shrink-0 place-items-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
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
      <div className="mt-7 grid grid-cols-3 gap-3 border-t border-teal-border pt-5">
        <Metric label="Sleep" value={sleepScore == null ? "—" : `${sleepScore}`} icon={<Moon size={15} />} />
        <Metric label="HRV" value={hrvMs == null ? "—" : `${Math.round(hrvMs)} ms`} icon={<TrendingUp size={15} />} />
        <Metric label="Body battery" value={bodyBattery == null ? "—" : `${bodyBattery}%`} icon={<Battery size={15} />} />
      </div>
    </section>
  );
}

function Metric({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-[11px] text-muted">{icon}{label}</div>
      <div className="mt-1.5 text-sm font-semibold">{value}</div>
    </div>
  );
}
