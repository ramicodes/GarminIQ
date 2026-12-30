import { formatDateKey } from "@/lib/dates";
import type { CheckIn } from "@/lib/experiment-data";

export const dayLabel = (day: string) => formatDateKey(day, { weekday: "short", month: "short", day: "numeric" });
export const dayState = (checkIn: CheckIn | undefined) => (checkIn ? (checkIn.kept ? "kept to it" : "missed") : "no check-in");
const look = (checkIn: CheckIn | undefined) => (checkIn ? (checkIn.kept ? "bg-current" : "border-2 border-current") : "bg-line/60");

/** One square per day: filled when kept, outlined when missed, plain without a check-in. */
export function KeptDays({ days, checkIns, color, today, selected, onSelect }: {
  days: string[];
  checkIns: CheckIn[];
  color: string;
  today?: string;
  selected?: string;
  onSelect?: (day: string) => void;
}) {
  const byDay = new Map(checkIns.map((item) => [item.date, item]));
  const list = `grid grid-cols-7 gap-2 sm:grid-cols-[repeat(14,minmax(0,1fr))] ${color}`;
  if (!onSelect) {
    const kept = checkIns.filter((item) => item.kept).length;
    return (
      <div role="img" aria-label={`${days.length} days: ${kept} kept, ${checkIns.length - kept} missed, ${days.length - checkIns.length} without a check-in`} className={list}>
        {days.map((day) => <span key={day} title={`${dayLabel(day)}: ${dayState(byDay.get(day))}`} className={`h-7 rounded-lg ${look(byDay.get(day))}`} />)}
      </div>
    );
  }
  return (
    <div role="group" aria-label="Days of the experiment" className={list}>
      {days.map((day) => (
        <button
          key={day} type="button" disabled={!today || day > today} aria-pressed={selected === day} aria-label={`${dayLabel(day)}: ${day === today ? "today, " : ""}${dayState(byDay.get(day))}`}
          onClick={() => onSelect(day)}
          className={`h-9 rounded-xl outline-offset-2 transition-transform enabled:hover:scale-105 disabled:opacity-50 ${look(byDay.get(day))} ${selected === day ? "outline outline-2 outline-ink" : ""}`}
        />
      ))}
    </div>
  );
}
