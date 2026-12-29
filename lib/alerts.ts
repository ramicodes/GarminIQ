import {
  baselineBefore,
  favourableDeviation,
  formatReading,
  median,
  plausibleReading,
  RANGE_SPREADS,
  type DayRecord,
  type SignalKey,
} from "@/lib/baseline";

const WINDOW_DAYS = 7;
const MIN_WINDOW_READINGS = 4;
/**
 * An alert starts when the week's median leaves the usual range on the unfavourable side, and ends
 * once it is back within the second value. Simulated years of ordinary variation set these limits.
 */
const START_SPREADS = RANGE_SPREADS;
const END_SPREADS = 0.5;
const SEVERE_SPREADS = 2.5;
/** One night counts as unusual only when separate signals agree. */
const UNUSUAL_SPREADS = 2.5;
const UNUSUAL_NIGHT_ACTIVE_DAYS = 7;

export const ALERT_TYPES = [
  "SUSTAINED_LOW_HRV",
  "SUSTAINED_HIGH_RESTING_HR",
  "SUSTAINED_SHORT_SLEEP",
  "UNUSUAL_NIGHT",
] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export interface AlertFinding {
  type: AlertType;
  /** First day on which the change was detected. */
  date: string;
  severity: "MEDIUM" | "HIGH";
  title: string;
  detail: string;
  active: boolean;
}

const SUSTAINED: Array<{ type: AlertType; key: SignalKey; title: string; subject: string }> = [
  { type: "SUSTAINED_LOW_HRV", key: "hrvMs", title: "HRV lower than usual this week", subject: "HRV" },
  { type: "SUSTAINED_HIGH_RESTING_HR", key: "restingHeartRateBpm", title: "Resting heart rate higher than usual this week", subject: "resting heart rate" },
  { type: "SUSTAINED_SHORT_SLEEP", key: "sleepDurationMin", title: "Less sleep than usual this week", subject: "time asleep" },
];

function weekAgainstBaseline(days: readonly DayRecord[], index: number, key: SignalKey) {
  const start = index - WINDOW_DAYS + 1;
  if (start < 0) return null;
  const values = days.slice(start, index + 1).flatMap((day) => plausibleReading(day, key) ?? []);
  // The baseline stops before this week, so the change is not compared with itself.
  const baseline = baselineBefore(days, start, key);
  if (values.length < MIN_WINDOW_READINGS || !baseline) return null;
  const middle = median(values);
  return { middle, baseline, readings: values.length, below: -favourableDeviation(middle, baseline, key) };
}

function sustainedChanges(days: readonly DayRecord[], rule: (typeof SUSTAINED)[number]): AlertFinding[] {
  const findings: AlertFinding[] = [];
  let current: AlertFinding | null = null;
  for (const [index, day] of days.entries()) {
    const week = weekAgainstBaseline(days, index, rule.key);
    if (current) {
      if (!week || week.below < END_SPREADS) {
        current.active = false;
        current = null;
      } else if (week.below >= SEVERE_SPREADS) {
        current.severity = "HIGH";
      }
    } else if (week && week.below >= START_SPREADS) {
      current = {
        type: rule.type,
        date: day.date,
        severity: week.below >= SEVERE_SPREADS ? "HIGH" : "MEDIUM",
        title: rule.title,
        detail: `When this began, your 7-day median ${rule.subject} was ${formatReading(week.middle, rule.key)}, against your usual ${formatReading(week.baseline.center, rule.key)}. It uses ${week.readings} recent and ${week.baseline.readings} earlier readings.`,
        active: true,
      };
      findings.push(current);
    }
  }
  return findings;
}

function unusualNights(days: readonly DayRecord[]): AlertFinding[] {
  return days.flatMap((day, index): AlertFinding[] => {
    const unusual = (key: SignalKey) => {
      const value = plausibleReading(day, key);
      const baseline = value === null ? null : baselineBefore(days, index, key);
      if (value === null || !baseline || -favourableDeviation(value, baseline, key) < UNUSUAL_SPREADS) return null;
      return { key, value, baseline };
    };
    // Sleep score and time asleep overlap, so together they count once.
    const signals = [
      unusual("hrvMs"),
      unusual("restingHeartRateBpm"),
      unusual("sleepScore") ?? unusual("sleepDurationMin"),
    ].filter((signal) => signal !== null);
    if (signals.length < 2) return [];
    const names: Record<SignalKey, string> = {
      hrvMs: "HRV",
      restingHeartRateBpm: "resting heart rate",
      sleepScore: "sleep score",
      sleepDurationMin: "time asleep",
    };
    const list = signals
      .map(({ key, value, baseline }) => `${names[key]} ${formatReading(value, key)} (usually ${formatReading(baseline.center, key)})`)
      .join(", ");
    return [{
      type: "UNUSUAL_NIGHT",
      date: day.date,
      severity: signals.length === 3 ? "HIGH" : "MEDIUM",
      title: "Several signals were unusual on the same night",
      detail: `${list[0].toUpperCase()}${list.slice(1)}. If the watch was loose or not worn, the readings may be wrong.`,
      active: days.length - 1 - index < UNUSUAL_NIGHT_ACTIVE_DAYS,
    }];
  });
}

/** Every change found in the history; `active` marks those that still matter on the last day. */
export function findAlerts(days: readonly DayRecord[]): AlertFinding[] {
  return [...SUSTAINED.flatMap((rule) => sustainedChanges(days, rule)), ...unusualNights(days)];
}
