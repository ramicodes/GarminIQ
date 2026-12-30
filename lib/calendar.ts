import { addDays, dateFromKey } from "@/lib/dates";
import { usualAt, type TrendData, type TrendKey } from "@/lib/trends";

export type CalendarMeasure = TrendKey | "training";

export interface DayShade {
  /** 0 is well below the usual range, 1 is well above it, and the middle of the range is 0.5. */
  level: number;
  standing: "above" | "within" | "below";
}

/** How strongly to colour a day: its reading against the usual range at that time. */
export function shadeAgainstUsual(value: number | null, low: number | null, high: number | null): DayShade | null {
  if (value === null || low === null || high === null) return null;
  // The usual range fills the middle half of the scale.
  const level = high > low ? 0.25 + ((value - low) / (high - low)) * 0.5 : value > high ? 1 : value < low ? 0 : 0.5;
  return { level: Math.max(0, Math.min(1, level)), standing: value > high ? "above" : value < low ? "below" : "within" };
}

const LONG_DAY_MIN = 120;

export function shadeFor(data: TrendData, index: number, measure: CalendarMeasure): DayShade | null {
  if (measure === "training") {
    const minutes = data.trainingMinutes[index];
    return minutes ? { level: Math.min(1, 0.25 + (minutes / LONG_DAY_MIN) * 0.75), standing: "within" } : null;
  }
  const values = data.series[measure];
  const value = values[index] ?? null;
  // Without a reading there is nothing to compare, so the range is not worked out.
  const [low, high] = (value !== null && usualAt(values, measure, index)) || [null, null];
  return shadeAgainstUsual(value, low, high);
}

/** Days of a month in weeks from Monday; null pads the first and last week. */
export function monthCells(month: string): Array<string | null> {
  const first = `${month}-01`;
  const lead = (dateFromKey(first).getUTCDay() + 6) % 7;
  const cells: Array<string | null> = Array(lead).fill(null);
  for (let day = first; day.startsWith(month); day = addDays(day, 1)) cells.push(day);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** The month a number of months away, as YYYY-MM. */
export function shiftMonth(month: string, by: number): string {
  const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by;
  return `${String(Math.floor(total / 12)).padStart(4, "0")}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** A day from the page address, kept between the first stored day and today. */
export function chooseDay(requested: unknown, first: string, today: string): string | null {
  if (typeof requested !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(requested)) return null;
  const date = dateFromKey(requested);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== requested) return null;
  return requested < first || requested > today ? null : requested;
}
