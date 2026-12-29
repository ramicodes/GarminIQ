"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { DayReadings, TREND_MOODS } from "@/components/dashboard/day-readings";
import { SportIcon } from "@/components/dashboard/training/sport";
import { useMood, type Mood } from "@/components/visual/backdrop";
import { SIGNAL_TEXT } from "@/components/visual/range-bar";
import { monthCells, shadeFor, shiftMonth, type CalendarMeasure } from "@/lib/calendar";
import { addDays, dateFromKey, formatDateKey } from "@/lib/dates";
import { formatGuideValue, GUIDE_SIGNALS } from "@/lib/guide";
import type { Session } from "@/lib/training";
import { TREND_KEYS, type TrendData } from "@/lib/trends";
import { hours } from "@/lib/weekly-text";

export type CalendarSession = Pick<Session, "id" | "day" | "time" | "type" | "sport" | "minutes" | "km">;

const MEASURES: CalendarMeasure[] = ["training", ...TREND_KEYS];
const measureLabel = (measure: CalendarMeasure) => (measure === "training" ? "Training" : GUIDE_SIGNALS[measure].label);
const moodOf = (measure: CalendarMeasure): Mood => (measure === "training" ? "move" : TREND_MOODS[measure]);
/** These add up through the day, so today is not finished. */
const UNFINISHED: ReadonlySet<CalendarMeasure> = new Set(["training", "steps", "stressAvg"]);
const DAY_MS = 86_400_000;
/** Alert checks look back over the past year only. */
const ALERT_DAYS = 365;

export function TrainingCalendar({ data, sessions, alerts, alertsCheckedThrough, today, firstDay, initialDay }: {
  data: TrendData;
  sessions: CalendarSession[];
  alerts: Array<{ id: string; date: string; title: string }>;
  alertsCheckedThrough: string | null;
  today: string;
  firstDay: string;
  initialDay: string;
}) {
  const [measure, setMeasure] = useState<CalendarMeasure>("training");
  const [view, setView] = useState<"month" | "year">("month");
  const [selected, setSelected] = useState(initialDay);
  const [month, setMonth] = useState(initialDay.slice(0, 7));
  useMood(moodOf(measure));
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarSession[]>();
    for (const session of sessions) map.set(session.day, [session, ...(map.get(session.day) ?? [])]);
    return map;
  }, [sessions]);
  const indexOf = (day: string) => Math.round((dateFromKey(day).getTime() - dateFromKey(data.start).getTime()) / DAY_MS);
  const year = month.slice(0, 4);
  const step = view === "month" ? 1 : 12;
  const [oldest, newest] = [firstDay.slice(0, 7), today.slice(0, 7)];
  const canGo = (by: number) => (view === "month" ? shiftMonth(month, by) >= oldest && shiftMonth(month, by) <= newest : by < 0 ? year > oldest.slice(0, 4) : year < newest.slice(0, 4));
  const move = (by: number) => setMonth((current) => [oldest, shiftMonth(current, by * step), newest].sort()[1]);
  const years = Array.from({ length: Number(today.slice(0, 4)) - Number(firstDay.slice(0, 4)) + 1 }, (_, index) => String(Number(today.slice(0, 4)) - index));

  function select(day: string) {
    if (day < firstDay || day > today) return;
    setSelected(day);
    setMonth(day.slice(0, 7));
    window.history.replaceState(null, "", `?d=${day}`);
  }

  const describe = (day: string) => {
    const index = indexOf(day);
    const count = byDay.get(day)?.length ?? 0;
    const workouts = count ? `, ${count} ${count === 1 ? "session" : "sessions"}` : "";
    const value = measure === "training" ? null : data.series[measure].values[index] ?? null;
    const words = { above: "above your usual", within: "within your usual", below: "below your usual" };
    const shade = shadeFor(data, index, measure);
    const reading = measure === "training" ? (data.trainingMinutes[index] ? `, ${hours(data.trainingMinutes[index]!)}` : ", no workout")
      : value === null ? ", no reading" : `, ${formatGuideValue(value, measure)}${shade ? `, ${words[shade.standing]}` : ""}`;
    return `${formatDateKey(day, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}${reading}${workouts}`;
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <h1 className="text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.04em]" aria-live="polite">
          {view === "month" ? formatDateKey(`${month}-01`, { month: "long", year: "numeric" }) : year}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Year" value={year} onChange={(event) => setMonth([oldest, `${event.target.value}-${month.slice(5)}`, newest].sort()[1])} className="h-11 rounded-full border border-line bg-surface px-4 text-sm font-medium">
            {years.map((item) => <option key={item}>{item}</option>)}
          </select>
          <button type="button" aria-label={`Previous ${view}`} disabled={!canGo(-1)} onClick={() => move(-1)} className={arrow}><ChevronLeft size={18} /></button>
          <button type="button" onClick={() => select(today)} className="h-11 rounded-full border border-line bg-surface px-5 text-sm font-medium hover:border-ink">Today</button>
          <button type="button" aria-label={`Next ${view}`} disabled={!canGo(1)} onClick={() => move(1)} className={arrow}><ChevronRight size={18} /></button>
          <div role="group" aria-label="View" className="flex rounded-full border border-line bg-surface p-1">
            {(["month", "year"] as const).map((item) => (
              <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)} className={`rounded-full px-4 py-2 text-sm font-medium capitalize ${view === item ? "bg-ink text-canvas" : "text-muted hover:text-ink"}`}>{item}</button>
            ))}
          </div>
        </div>
      </header>

      <div role="group" aria-label="Colour days by" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {MEASURES.map((item) => (
          <button key={item} type="button" aria-pressed={measure === item} onClick={() => setMeasure(item)} className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-medium transition-colors ${measure === item ? "border-ink bg-ink text-canvas" : "border-line bg-surface/85 text-muted hover:text-ink"}`}>
            <span className={`size-2.5 rounded-full bg-current ${SIGNAL_TEXT[moodOf(item)]}`} /> {measureLabel(item)}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="panel p-3 sm:p-6" aria-label="Calendar">
          {view === "month" ? (
            <>
              <div className="grid grid-cols-7 gap-1.5 pb-2 text-center text-xs font-medium text-muted sm:gap-2" aria-hidden="true">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span key={day}>{day}</span>)}
              </div>
              <div key={month} className="rise grid grid-cols-7 gap-1.5 sm:gap-2">
                {monthCells(month).map((day, position) => day === null || day > today || day < firstDay
                  ? <span key={day ?? `pad-${position}`} className="aspect-square rounded-xl p-1.5 text-xs text-muted sm:aspect-[1/0.92] sm:rounded-2xl sm:p-3 sm:text-sm">{day && Number(day.slice(8))}</span>
                  : <MonthDay key={day} day={day} data={data} index={indexOf(day)} measure={measure} sessions={byDay.get(day) ?? []} label={describe(day)} selected={selected === day} partial={day === today && UNFINISHED.has(measure)} onSelect={() => select(day)} />)}
              </div>
            </>
          ) : (
            <div key={year} className="rise grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`).map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={item < oldest || item > newest}
                  onClick={() => { setMonth(item); setView("month"); }}
                  aria-label={`Open ${formatDateKey(`${item}-01`, { month: "long", year: "numeric" })}`}
                  className="group flex flex-col justify-start rounded-2xl text-left disabled:opacity-35"
                >
                  <span className="block text-sm font-semibold group-enabled:group-hover:text-primary">{formatDateKey(`${item}-01`, { month: "long" })}</span>
                  <span className={`mt-2 grid w-full grid-cols-7 gap-[3px] ${SIGNAL_TEXT[moodOf(measure)]}`}>
                    {monthCells(item).map((day, position) => {
                      const shade = day && day >= firstDay && day <= today ? shadeFor(data, indexOf(day), measure) : null;
                      return <span key={day ?? position} className={`aspect-square rounded-[4px] ${!day ? "" : shade ? "bg-current" : "bg-line/60"}`} style={shade ? { opacity: 0.14 + shade.level * 0.86 } : undefined} />;
                    })}
                  </span>
                </button>
              ))}
            </div>
          )}
          <Legend measure={measure} view={view} />
        </section>

        <aside className="panel p-5 sm:p-7 xl:sticky xl:top-24" aria-label="Selected day">
          <div className="flex items-start justify-between gap-3">
            <div aria-live="polite">
              <h2 className="text-2xl font-semibold leading-tight tracking-tight">{formatDateKey(selected, { weekday: "long" })}</h2>
              <p className="text-sm text-muted">{formatDateKey(selected, { month: "long", day: "numeric", year: "numeric" })}{selected === today && ", so far"}</p>
            </div>
            <div className="flex">
              <button type="button" aria-label="Previous day" disabled={selected <= firstDay} onClick={() => select(addDays(selected, -1))} className={arrow}><ChevronLeft size={18} /></button>
              <button type="button" aria-label="Next day" disabled={selected >= today} onClick={() => select(addDays(selected, 1))} className={`${arrow} ml-1`}><ChevronRight size={18} /></button>
            </div>
          </div>
          {byDay.get(selected)?.length ? (
            <ul className="mt-5 space-y-3">
              {byDay.get(selected)!.map((session) => (
                <li key={session.id} className="flex items-center gap-3">
                  <SportIcon sport={session.sport} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{session.type}</span><span className="block text-xs text-muted">{session.time}</span></span>
                  <span className="text-right text-sm font-semibold tabular-nums">{session.km ? `${session.km.toFixed(1)} km` : ""}<span className={`block ${session.km ? "text-xs font-normal text-muted" : ""}`}>{hours(session.minutes)}</span></span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-5 text-sm text-muted">{selected === today ? "No session yet." : "No session."}</p>}
          <Alerts day={selected} alerts={alerts} checkedThrough={alertsCheckedThrough} />
          <div className="mt-6 border-t border-line pt-6"><DayReadings data={data} index={indexOf(selected)} /></div>
        </aside>
      </div>
    </div>
  );
}

const arrow = "grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink transition-colors hover:border-ink disabled:opacity-35 disabled:hover:border-line";

/** Fits a phone's day square: 1:08 for hours and minutes, 9.8k for steps. */
function shortValue(value: number, measure: CalendarMeasure) {
  if (measure === "training" || measure === "sleepDurationMin") return `${Math.floor(Math.round(value) / 60)}:${String(Math.round(value) % 60).padStart(2, "0")}`;
  if (measure === "steps" && value >= 1000) return `${(value / 1000).toFixed(value < 9950 ? 1 : 0)}k`;
  return String(Math.round(value));
}

function MonthDay({ day, data, index, measure, sessions, label, selected, partial, onSelect }: {
  day: string; data: TrendData; index: number; measure: CalendarMeasure; sessions: CalendarSession[]; label: string; selected: boolean; partial: boolean; onSelect: () => void;
}) {
  const shade = shadeFor(data, index, measure);
  const minutes = data.trainingMinutes[index];
  const reading = measure === "training" ? minutes || null : data.series[measure].values[index] ?? null;
  const value = reading === null ? "" : measure === "training" ? hours(reading) : formatGuideValue(reading, measure).replace(/ (ms|bpm)$/, "");
  const short = reading === null ? "" : shortValue(reading, measure);
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${label}${partial ? ", so far" : ""}`}
      onClick={onSelect}
      className={`lift relative aspect-square min-w-0 overflow-hidden rounded-xl bg-canvas/50 text-left sm:aspect-[1/0.92] sm:rounded-2xl ${selected ? "ring-2 ring-ink" : ""} ${SIGNAL_TEXT[moodOf(measure)]}`}
    >
      {/* Never stronger than 60%, so the ink on top stays readable in both themes. */}
      {shade && <span className="absolute inset-0 bg-current" style={{ opacity: (0.06 + shade.level * 0.5) * (partial ? 0.5 : 1) }} />}
      <span className="absolute left-1.5 top-1 text-xs font-medium text-ink sm:left-3 sm:top-2.5 sm:text-sm">{Number(day.slice(8))}</span>
      {shade && shade.standing !== "within" && <span className="absolute right-1.5 top-1 text-[10px] text-ink sm:right-3 sm:top-3 sm:text-xs" aria-hidden="true">{shade.standing === "above" ? "▲" : "▼"}</span>}
      <span className="absolute inset-x-1.5 bottom-1 truncate text-[11px] font-semibold tabular-nums text-ink sm:inset-x-3 sm:bottom-2.5 sm:text-base"><span className="sm:hidden">{short}</span><span className="hidden sm:inline">{value}</span></span>
      {measure !== "training" && sessions.length > 0 && <span className="absolute left-1.5 top-[42%] size-1.5 rounded-full bg-ink sm:left-3 sm:size-2" />}
    </button>
  );
}

function Legend({ measure, view }: { measure: CalendarMeasure; view: "month" | "year" }) {
  const training = measure === "training";
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 px-1 text-xs text-muted">
      <span className={`flex items-center gap-1.5 ${SIGNAL_TEXT[moodOf(measure)]}`}>
        <span className="mr-1 text-muted">{training ? "Shorter" : "Below your usual"}</span>
        {[0, 0.25, 0.5, 0.75, 1].map((level) => <span key={level} className="size-3.5 rounded bg-current" style={{ opacity: view === "year" ? 0.14 + level * 0.86 : 0.06 + level * 0.5 }} />)}
        <span className="ml-1 text-muted">{training ? "Longer" : "Above your usual"}</span>
      </span>
      {view === "month" && !training && <span>▲▼ outside your usual range</span>}
      {view === "month" && !training && <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-ink" /> trained</span>}
      <span>Stronger colour means more, not better.</span>
    </div>
  );
}

function Alerts({ day, alerts, checkedThrough }: { day: string; alerts: Array<{ id: string; date: string; title: string }>; checkedThrough: string | null }) {
  const found = alerts.filter(({ date }) => date === day);
  const checked = checkedThrough !== null && day <= checkedThrough && day > addDays(checkedThrough, -ALERT_DAYS);
  if (found.length) {
    return <ul className="mt-5 space-y-2">{found.map(({ id, title }) => <li key={id} className="rounded-2xl bg-warning-soft px-4 py-3 text-sm font-medium text-warning">{title}</li>)}</ul>;
  }
  return <p className="mt-3 text-xs text-muted">{checked ? "No alert began on this day." : "Alerts have not been checked for this day."}</p>;
}
