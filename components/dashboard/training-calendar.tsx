"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface CalendarEntry {
  date: string;
  steps: number | null;
  sleepScore: number | null;
  activities: Array<{ id: string; activityType: string; durationSeconds: number }>;
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function monthOf(key: string) {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1);
}

export function TrainingCalendar({ entries, today }: { entries: CalendarEntry[]; today: string }) {
  const [month, setMonth] = useState(() => monthOf(today));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const byDate = useMemo(() => new Map(entries.map((entry) => [entry.date, entry])), [entries]);
  const years = useMemo(() => {
    const listed = [month.getFullYear(), Number(today.slice(0, 4)), ...entries.map((entry) => Number(entry.date.slice(0, 4)))];
    const first = Math.min(...listed);
    return Array.from({ length: Math.max(...listed) - first + 1 }, (_, index) => first + index).reverse();
  }, [entries, month, today]);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const leadingDays = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const monthPrefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-`;
  const trainingDays = entries.filter((entry) => entry.date.startsWith(monthPrefix) && entry.activities.length > 0).length;
  const cells = [...Array(leadingDays).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  while (cells.length % 7) cells.push(null);
  const selected = selectedDate ? byDate.get(selectedDate) : null;

  function moveMonth(amount: number) {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));
    setSelectedDate(null);
  }

  return (
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(250px,0.7fr)]">
      <div className="rounded-xl border border-line bg-white p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{month.toLocaleDateString("en", { month: "long", year: "numeric" })}</h2>
            <p className="mt-1 text-xs text-muted">{trainingDays} training days recorded</p>
          </div>
          <div className="flex gap-1">
            <select
              aria-label="Year"
              value={month.getFullYear()}
              onChange={(event) => { setMonth(new Date(Number(event.target.value), month.getMonth(), 1)); setSelectedDate(null); }}
              className="h-9 rounded-lg border border-line bg-white px-2 text-sm outline-none focus:border-teal focus:ring-2 focus:ring-teal/20"
            >
              {years.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
            <Button variant="outline" size="icon" aria-label="Previous month" onClick={() => moveMonth(-1)}><ChevronLeft size={16} /></Button>
            <Button variant="outline" size="sm" onClick={() => { setMonth(monthOf(today)); setSelectedDate(today); }}>Today</Button>
            <Button variant="outline" size="icon" aria-label="Next month" onClick={() => moveMonth(1)}><ChevronRight size={16} /></Button>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-7 border-b border-line pb-2 text-center text-[11px] font-semibold text-muted">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, index) => {
            if (day == null) return <div key={`empty-${index}`} className="min-h-[65px] border-b border-r border-line bg-canvas/50 sm:min-h-[90px]" />;
            const date = new Date(month.getFullYear(), month.getMonth(), day);
            const key = dateKey(date);
            const entry = byDate.get(key);
            const isSelected = selectedDate === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDate(key)}
                aria-pressed={isSelected}
                aria-label={`${date.toLocaleDateString("en", { month: "long", day: "numeric" })}, ${entry?.activities.length ?? 0} activities`}
                className={`min-h-[65px] border-b border-r border-line p-1.5 text-left transition-colors hover:bg-teal-soft/60 sm:min-h-[90px] sm:p-2 ${
                  isSelected ? "bg-teal-soft ring-2 ring-inset ring-teal" : "bg-white"
                }`}
              >
                <span className={`grid size-6 place-items-center rounded-md text-xs ${isSelected ? "bg-teal text-white" : "text-ink"}`}>{day}</span>
                {entry?.activities.length ? (
                  <span className="mt-1 block truncate rounded bg-teal-soft px-1 py-0.5 text-center text-[10px] font-semibold text-teal sm:text-left">
                    {entry.activities.length}
                    <span className="hidden sm:inline"> {entry.activities.length === 1 ? "workout" : "workouts"}</span>
                  </span>
                ) : entry && (
                  <span className="mt-1 hidden text-[10px] text-muted sm:block">{entry.steps?.toLocaleString() ?? "—"} steps</span>
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex items-center gap-2 text-xs text-muted">
          <span className="size-2 rounded-sm bg-teal" /> <span className="sm:hidden">Number of workouts</span><span className="hidden sm:inline">Activity recorded</span>
        </p>
      </div>
      <aside className="rounded-xl border border-line bg-white p-5 shadow-card">
        <div className="flex items-center gap-2 text-teal"><CalendarDays size={17} /><h2 className="text-sm font-semibold text-ink">Day details</h2></div>
        {selectedDate ? (
          <>
            <p className="mt-4 text-sm font-semibold">
              {new Date(`${selectedDate}T12:00:00`).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })}
            </p>
            {selected ? (
              <>
                <dl className="mt-4 grid grid-cols-2 gap-3">
                  <Detail label="Steps" value={selected.steps?.toLocaleString() ?? "—"} />
                  <Detail label="Sleep score" value={selected.sleepScore == null ? "—" : String(selected.sleepScore)} />
                </dl>
                <div className="mt-5 border-t border-line pt-4">
                  <h3 className="text-xs font-semibold text-muted">ACTIVITIES</h3>
                  {selected.activities.length ? (
                    <ul className="mt-2 space-y-2">
                      {selected.activities.map((activity) => (
                        <li key={activity.id} className="flex justify-between gap-3 text-sm">
                          <span className="truncate">{activity.activityType}</span>
                          <span className="shrink-0 text-muted">{Math.round(activity.durationSeconds / 60)} min</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-2 text-xs text-muted">No activities recorded.</p>}
                </div>
              </>
            ) : <p className="mt-2 text-xs text-muted">No health or activity data for this day.</p>}
          </>
        ) : (
          <p className="mt-3 text-xs leading-5 text-muted">Select a day to see its recorded steps, sleep score, and activities.</p>
        )}
      </aside>
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-line bg-canvas p-3"><dt className="text-[11px] text-muted">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd></div>;
}
