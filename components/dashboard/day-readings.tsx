import type { Mood } from "@/components/visual/backdrop";
import { RangeBar } from "@/components/visual/range-bar";
import { formatGuideValue, GUIDE_SIGNALS } from "@/lib/guide";
import type { GuideKey } from "@/lib/guide";
import { TREND_KEYS, usualAt, type TrendData, type TrendKey } from "@/lib/trends";

export const TREND_MOODS: Record<TrendKey, Mood> = {
  hrvMs: "heart", restingHeartRateBpm: "heart", sleepDurationMin: "sleep", sleepScore: "sleep", steps: "move", stressAvg: "ready",
};

/** The colour that stands for each signal wherever it appears. */
export const SIGNAL_MOODS: Record<GuideKey, Mood> = { ...TREND_MOODS, bodyBattery: "ready", spo2Avg: "heart" };

/** Every reading of one day against the usual range at that time. */
export function DayReadings({ data, index, className = "" }: { data: TrendData; index: number; className?: string }) {
  return (
    <ul className={`grid gap-x-10 gap-y-5 ${className}`}>
      {TREND_KEYS.map((key) => {
        const values = data.series[key];
        const value = values[index] ?? null;
        const [from, to] = usualAt(values, key, index) ?? [null, null];
        const usual = from !== null && to !== null ? `Usually ${formatGuideValue(from, key)} to ${formatGuideValue(to, key)}` : "Too few earlier readings to know your usual";
        return (
          <li key={key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-muted">{GUIDE_SIGNALS[key].label}</span>
              <span className="text-lg font-semibold tabular-nums">{value === null ? "No reading" : formatGuideValue(value, key)}</span>
            </div>
            <div className="mt-2">
              {from !== null && to !== null && <RangeBar value={value} low={from} high={to} color={TREND_MOODS[key]} label={usual} />}
              <span className="mt-2 block text-xs text-muted">{usual}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
