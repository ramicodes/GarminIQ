import { Waypoints } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { MIN_PAIRS, type Relationship } from "@/lib/relationships";

const verdicts: Record<Relationship["verdict"], { label: string; style: string }> = {
  "not-enough-data": { label: "Not enough data", style: "bg-canvas text-muted" },
  "no-clear-link": { label: "No clear link", style: "bg-canvas text-muted" },
  weak: { label: "Weak link", style: "bg-info-soft text-info" },
  moderate: { label: "Moderate link", style: "bg-teal-soft text-teal" },
  strong: { label: "Strong link", style: "bg-teal-soft text-teal" },
};

const signed = (value: number) => `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(2)}`;

function finding({ predictor, outcome, pairs, verdict, correlation, difference }: Relationship) {
  if (verdict === "not-enough-data") return `This needs at least ${MIN_PAIRS} days with both readings. You have ${pairs}.`;
  if (verdict === "no-clear-link") return "Your readings don't show a dependable link. Any pattern could be chance.";
  const name = outcome === "hrvMs" ? "HRV" : "resting heart rate";
  const days = predictor === "trainingMinutes" ? "training more than usual" : "sleeping longer than usual";
  const direction = (correlation ?? 0) > 0 ? "higher" : "lower";
  // The size is quoted only when it agrees with the overall direction.
  const agrees = difference !== null && Math.sign(difference) === Math.sign(correlation ?? 0) && Math.abs(difference) >= 0.5;
  const size = agrees
    ? ` The gap between your highest and lowest quarter of days is about ${Math.abs(difference).toFixed(1)} ${outcome === "hrvMs" ? "ms" : "bpm"}.`
    : "";
  return `Your ${name} tends to be ${direction} after ${days}.${size}`;
}

export function RelationshipsCard({ relationships }: { relationships: Relationship[] }) {
  return (
    <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
      <div className="flex items-center gap-2 text-xs font-medium text-muted">
        <Waypoints size={15} className="text-teal" /> TESTED PATTERNS
      </div>
      <h2 className="mt-2 text-lg font-semibold tracking-tight">What moves with your recovery</h2>
      <p className="mt-1 text-xs leading-5 text-muted">Based on up to a year of your days, each compared with the month around it.</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {relationships.map((item) => (
          <li key={item.id} className="py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{item.title}</h3>
              <Badge variant="outline" className={`border-transparent px-2 py-0.5 text-[11px] ${verdicts[item.verdict].style}`}>
                {verdicts[item.verdict].label}
              </Badge>
            </div>
            <p className="mt-1.5 text-xs leading-5 text-ink">{finding(item)}</p>
            {item.correlation !== null && item.interval && (
              <p className="mt-1 text-[11px] tabular-nums leading-5 text-muted">
                {item.pairs} days · strength {signed(item.correlation)} (likely between {signed(item.interval[0])} and {signed(item.interval[1])})
              </p>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>Strength runs from −1 to +1; 0 means no link. A link does not show what caused it.</span>
        <a href="/dashboard/trends" className="font-medium text-teal hover:underline">Explore metrics</a>
      </div>
    </section>
  );
}
