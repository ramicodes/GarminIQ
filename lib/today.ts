import { plausibleReading, type DayRecord, type SignalKey } from "@/lib/baseline";
import { computeReadiness, scoreKind } from "@/lib/readiness";

export const HISTORY_DAYS = 60;

export interface HistoryDay extends Record<SignalKey, number | null> {
  date: string;
  /** Readiness on that day, judged only by the days before it. */
  score: number | null;
}

/** The past 60 days, oldest first and ending with the last day in the list. */
export function buildHistory(days: readonly DayRecord[]): HistoryDay[] {
  const start = Math.max(0, days.length - HISTORY_DAYS);
  // One kind for the whole ring, so its days can be compared.
  const kind = scoreKind(days);
  return days.slice(start).map((day, offset) => {
    const readiness = computeReadiness(days.slice(0, start + offset + 1), kind);
    return {
      date: day.date,
      score: readiness.status === "scored" ? readiness.score : null,
      hrvMs: plausibleReading(day, "hrvMs"),
      restingHeartRateBpm: plausibleReading(day, "restingHeartRateBpm"),
      sleepScore: plausibleReading(day, "sleepScore"),
      sleepDurationMin: plausibleReading(day, "sleepDurationMin"),
    };
  });
}

export type Standing = "above" | "within" | "below";

/** Where a reading sits against its usual range, in words and never as good or bad. */
export function standing(value: number, low: number, high: number): Standing {
  return value > high ? "above" : value < low ? "below" : "within";
}

export const STANDING_TEXT: Record<Standing, string> = {
  above: "Above your usual",
  within: "Within your usual",
  below: "Below your usual",
};
