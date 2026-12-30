"use client";

import { ChevronRight, X } from "lucide-react";
import { useMemo, useState } from "react";
import { RunProgress } from "@/components/dashboard/training/run-progress";
import { RunningYears } from "@/components/dashboard/training/running-years";
import { SessionSheet, type Mornings } from "@/components/dashboard/training/session-sheet";
import { SPORT_STYLE, SportIcon } from "@/components/dashboard/training/sport";
import { TrainingBars } from "@/components/dashboard/training/training-bars";
import { SetMood } from "@/components/visual/backdrop";
import { formatDateKey } from "@/lib/dates";
import { lastSevenDays, SHORT_SESSION_MIN, SPORT_LABEL, SPORTS, unpackSessions, type PackedSessions, type Session, type Sport, type TrainingBar } from "@/lib/training";
import { hours, plural } from "@/lib/weekly-text";

const PAGE = 30;

export function TrainingExplorer({ packed, mornings, today, firstDay }: { packed: PackedSessions; mornings: Mornings; today: string; firstDay: string }) {
  const sessions = useMemo(() => unpackSessions(packed), [packed]);
  const [sport, setSport] = useState<Sport | null>(null);
  const [period, setPeriod] = useState<TrainingBar | null>(null);
  const [open, setOpen] = useState<Session | null>(null);
  const inSport = useMemo(() => (sport ? sessions.filter((session) => session.sport === sport) : sessions), [sessions, sport]);
  const listed = useMemo(() => (period ? inSport.filter(({ day }) => day >= period.start && day <= period.end) : inSport), [inSport, period]);
  const week = useMemo(() => lastSevenDays(inSport, today, firstDay), [firstDay, inSport, today]);
  const sports = useMemo(() => SPORTS.filter((item) => sessions.some((session) => session.sport === item)), [sessions]);
  const name = sport ? SPORT_LABEL[sport].toLowerCase() : "training";

  if (!sessions.length) {
    return (
      <div className="panel px-6 py-20 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">No training recorded yet</h1>
        <p className="mt-2 text-muted">Your sessions appear here after the first Garmin sync.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <SetMood mood="move" />
      <header className="pb-2">
        <h1 className="max-w-4xl text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.04em]">
          {week.change === "more" ? `More ${name} than usual.` : week.change === "less" ? `Less ${name} than usual.` : week.change ? `Your usual amount of ${name}.` : `${hours(week.minutes)} of ${name} this week.`}
        </h1>
        <p className="mt-4 text-[17px] text-muted">
          {hours(week.minutes)} in the last 7 days{week.usual === null ? "." : `, against an average of ${hours(week.usual)} a week over the 8 weeks before.`}
        </p>
      </header>

      <div role="group" aria-label="Sport" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {[null, ...sports].map((item) => (
          <button
            key={item ?? "all"}
            type="button"
            aria-pressed={sport === item}
            onClick={() => setSport(item)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-medium transition-colors ${sport === item ? "border-ink bg-ink text-canvas" : "border-line bg-surface/85 text-muted hover:text-ink"}`}
          >
            {item && <span className={`size-2.5 rounded-full ${SPORT_STYLE[item].bar}`} />}
            {item ? SPORT_LABEL[item] : "Everything"}
          </button>
        ))}
      </div>

      <TrainingBars sessions={inSport} today={today} firstDay={firstDay} selected={period} onSelect={setPeriod} />
      {(sport === null || sport === "run") && <RunningYears sessions={sessions} today={today} firstDay={firstDay} onOpen={setOpen} />}
      <Records sessions={inSport} onOpen={setOpen} />
      {(sport === null || sport === "run") && <RunProgress sessions={sessions} today={today} onOpen={setOpen} />}
      <SessionList key={`${sport}${period?.start}`} sessions={listed} period={period} onClear={() => setPeriod(null)} onOpen={setOpen} />
      <p className="text-xs leading-5 text-muted">This describes what you recorded. It can&apos;t show what caused a change, and it is not medical or training advice.</p>
      {open && <SessionSheet key={open.id} session={open} sessions={sessions} mornings={mornings} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Records({ sessions, onOpen }: { sessions: Session[]; onOpen: (session: Session) => void }) {
  const best = (value: (session: Session) => number | null) => sessions.reduce<Session | null>((top, session) => ((value(session) ?? 0) > (top ? value(top) ?? 0 : 0) ? session : top), null);
  const furthest = (sport: Sport) => best((session) => (session.sport === sport ? session.km : null));
  const items = [
    ["Longest run", furthest("run"), (session: Session) => `${session.km!.toFixed(1)} km`],
    ["Longest ride", furthest("ride"), (session: Session) => `${session.km!.toFixed(1)} km`],
    ["Longest session", best((session) => session.minutes), (session: Session) => hours(session.minutes)],
    ["Biggest climb", best((session) => session.climb), (session: Session) => `${session.climb!.toLocaleString("en")} m`],
  ] as const;
  const shown = items.flatMap(([label, session, format]) => (session ? [{ label, session, value: format(session) }] : []));
  return (
    <section aria-label="Your records" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {shown.map(({ label, session, value }) => (
        <button key={label} type="button" onClick={() => onOpen(session)} className="lift panel p-4 text-left sm:p-5">
          <span className="text-sm font-medium text-muted">{label}</span>
          <span className="mt-1 block text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">{value}</span>
          <span className="mt-1 block text-xs text-muted">{formatDateKey(session.day, { month: "short", day: "numeric", year: "numeric" })}</span>
        </button>
      ))}
    </section>
  );
}

function SessionList({ sessions, period, onClear, onOpen }: { sessions: Session[]; period: TrainingBar | null; onClear: () => void; onOpen: (session: Session) => void }) {
  const [limit, setLimit] = useState(PAGE);
  const [query, setQuery] = useState("");
  const [showShort, setShowShort] = useState(false);
  const found = useMemo(() => {
    const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
    if (!words.length) return sessions;
    return sessions.filter(({ type, day }) => {
      const text = `${type} ${formatDateKey(day, { month: "long", day: "numeric", year: "numeric" })}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [query, sessions]);
  const short = found.filter(({ minutes }) => minutes < SHORT_SESSION_MIN).length;
  const visible = showShort ? found : found.filter(({ minutes }) => minutes >= SHORT_SESSION_MIN);
  const months = new Map<string, Session[]>();
  for (const session of visible.slice(0, limit)) {
    const month = session.day.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), session]);
  }
  return (
    <section className="panel p-5 sm:p-8" aria-labelledby="sessions">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="sessions" className="text-2xl font-semibold tracking-tight sm:text-3xl">Sessions</h2>
        <input
          type="search"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setLimit(PAGE); }}
          aria-label="Search sessions"
          placeholder="Search type or date"
          className="h-11 w-full rounded-full border border-line bg-canvas/60 px-5 text-sm sm:w-64"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted" aria-live="polite">
        {plural(visible.length, "session")}
        {period && (
          <button type="button" onClick={onClear} className="flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 font-medium text-ink">
            {formatDateKey(period.start, { month: "short", day: "numeric", year: "numeric" })} to {formatDateKey(period.end)} <X size={14} aria-label="Clear" />
          </button>
        )}
        {short > 0 && (
          <button type="button" onClick={() => setShowShort(!showShort)} className="font-medium text-primary hover:underline">
            {showShort ? "Hide" : "Show"} {short} under {SHORT_SESSION_MIN} minutes
          </button>
        )}
      </div>
      {[...months].map(([month, items]) => (
        <div key={month} className="mt-7">
          <h3 className="text-sm font-semibold text-muted">{formatDateKey(`${month}-01`, { month: "long", year: "numeric" })}</h3>
          <ul className="mt-2 divide-y divide-line/70">
            {items.map((session) => (
              <li key={session.id}>
                <button type="button" onClick={() => onOpen(session)} className="group -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-4 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-primary-soft/60">
                  <SportIcon sport={session.sport} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{session.type}</span>
                    <span className="block text-xs text-muted">{formatDateKey(session.day, { weekday: "short", month: "short", day: "numeric" })}, {session.time}</span>
                  </span>
                  <span className="hidden w-24 text-right text-sm tabular-nums text-muted sm:block">{session.heartRate ? `${session.heartRate} bpm` : ""}</span>
                  <span className="text-right tabular-nums">
                    <span className="block font-semibold">{session.km ? `${session.km.toFixed(1)} km` : hours(session.minutes)}</span>
                    {session.km !== null && <span className="block text-xs text-muted">{hours(session.minutes)}</span>}
                  </span>
                  <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted transition-transform group-hover:translate-x-1" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {!visible.length && <p className="py-12 text-center text-sm text-muted">No sessions here. Try another search, sport or period.</p>}
      {visible.length > limit && (
        <button type="button" onClick={() => setLimit(limit + 100)} className="mx-auto mt-7 block rounded-full border border-line px-6 py-3 text-sm font-semibold hover:border-ink">Show more</button>
      )}
    </section>
  );
}
