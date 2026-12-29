import type { Mood } from "@/components/visual/backdrop";

export const SIGNAL_TEXT: Record<Mood, string> = { ready: "text-ready", sleep: "text-sleep", heart: "text-heart", move: "text-move" };

/** The usual range as a soft band and the reading as a dot. */
export function RangeBar({ value, low, high, color, label }: {
  value: number | null;
  low: number;
  high: number;
  color: Mood;
  /** Full description for screen readers. */
  label: string;
}) {
  const margin = (high - low) * 0.45;
  const from = Math.min(low - margin, value ?? low);
  const to = Math.max(high + margin, value ?? high);
  const place = (reading: number) => 3 + ((reading - from) / (to - from || 1)) * 94;
  return (
    <span role="img" aria-label={label} className={`relative block h-3 w-full rounded-full bg-line/50 ${SIGNAL_TEXT[color]}`}>
      <span className="absolute inset-y-0 rounded-full bg-current opacity-35" style={{ left: `${place(low)}%`, right: `${100 - place(high)}%` }} />
      {value !== null && (
        <span
          className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface bg-current transition-[left] duration-700"
          style={{ left: `${place(value)}%` }}
        />
      )}
    </span>
  );
}
