"use client";

import { AppLink } from "@/components/dashboard/app-link";
import { X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { SportIcon } from "@/components/dashboard/training/sport";
import type { Mood } from "@/components/visual/backdrop";
import { RangeBar } from "@/components/visual/range-bar";
import { formatReading } from "@/lib/baseline";
import { dateFromKey, formatDateKey } from "@/lib/dates";
import { standing } from "@/lib/today";
import { formatPace, middleRange, MIN_SIMILAR, paceOf, similarSessions, type Session } from "@/lib/training";
import { usualAt, type Readings } from "@/lib/trends";
import { hours } from "@/lib/weekly-text";

/** Overnight readings, one per day from the start. */
export interface Mornings { start: string; hrvMs: Readings; restingHeartRateBpm: Readings }

export function SessionSheet({ session, sessions, mornings, onClose }: { session: Session; sessions: Session[]; mornings: Mornings; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);
  // Garmin files a night under the day it ends, so the night after a session is the next day.
  const morning = Math.round((dateFromKey(session.day).getTime() - dateFromKey(mornings.start).getTime()) / 86_400_000) + 1;
  const similar = useMemo(() => similarSessions(session, sessions), [session, sessions]);
  const speed = session.sport === "ride" && session.km ? session.km / (session.minutes / 60) : null;
  const pace = session.sport === "run" || session.sport === "walk" ? paceOf(session) : null;
  const rows: Array<{ label: string; value: number | null; all: Array<number | null>; format: (value: number) => string; color: Mood }> = [
    { label: "Pace", value: pace, all: similar.map(paceOf), format: formatPace, color: "move" },
    { label: "Speed", value: speed, all: similar.map((item) => (item.km ? item.km / (item.minutes / 60) : null)), format: (value) => `${value.toFixed(1)} km/h`, color: "move" },
    { label: "Average heart rate", value: session.heartRate, all: similar.map((item) => item.heartRate), format: (value) => `${Math.round(value)} bpm`, color: "heart" },
    { label: "Climb", value: session.climb || null, all: similar.map((item) => item.climb), format: (value) => `${Math.round(value)} m`, color: "move" },
  ];
  const compared = rows.flatMap((row) => {
    const range = middleRange(row.all.filter((value) => value !== null));
    return row.value === null || !range ? [] : [{ ...row, value: row.value, range }];
  });
  const facts = [
    ["Time", hours(session.minutes)],
    ["Distance", session.km && `${session.km.toFixed(2)} km`],
    ["Pace", pace && formatPace(pace)],
    ["Average heart rate", session.heartRate && `${session.heartRate} bpm`],
    ["Highest heart rate", session.maxHeartRate && `${session.maxHeartRate} bpm`],
    ["Climb", session.climb && `${session.climb} m`],
    ["Calories", session.calories && session.calories.toLocaleString("en")],
  ].filter(([, value]) => value) as Array<[string, string]>;
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby="session-title"
      onClose={onClose}
      // A click on the dialog itself, rather than on its content, is a click on the backdrop.
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className="min-h-full p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <SportIcon sport={session.sport} />
          <div className="min-w-0 flex-1">
            <h2 id="session-title" className="text-2xl font-semibold tracking-tight">{session.type}</h2>
            <p className="mt-1 text-sm text-muted">{formatDateKey(session.day, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}, {session.time}</p>
          </div>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-primary-soft hover:text-ink"><X size={20} /></button>
        </div>
        <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5">
          {facts.map(([label, value]) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight">{value}</dd></div>)}
        </dl>

        <h3 className="mt-9 text-lg font-semibold tracking-tight">Against your similar sessions</h3>
        {compared.length ? (
          <>
            <p className="mt-1 text-sm text-muted">{similar.length} sessions of the same sport and about the same {session.km ? "distance" : "length"}. The band holds the middle 80%.</p>
            <div className="mt-5 space-y-5">
              {compared.map(({ label, value, range, format, color }) => (
                <Row key={label} label={label} value={format(value)} note={`Usually ${format(range[0])} to ${format(range[1])}`} bar={<RangeBar value={value} low={range[0]} high={range[1]} color={color} label={`Usually ${format(range[0])} to ${format(range[1])}`} />} />
              ))}
            </div>
          </>
        ) : <p className="mt-1 text-sm text-muted">This needs at least {MIN_SIMILAR} similar sessions with the same readings. There are {similar.length}.</p>}

        <h3 className="mt-9 text-lg font-semibold tracking-tight">The next morning</h3>
        <div className="mt-4 space-y-5">
          <Morning label="HRV" values={mornings.hrvMs} index={morning} signal="hrvMs" />
          <Morning label="Resting heart rate" values={mornings.restingHeartRateBpm} index={morning} signal="restingHeartRateBpm" />
        </div>
        <p className="mt-5 text-xs leading-5 text-muted">Many things affect the next morning, so this session may not be the reason.</p>
        <AppLink href={`/dashboard/calendar?d=${session.day}`} className="mt-6 inline-block text-sm font-semibold text-primary hover:underline">See the whole day</AppLink>
      </div>
    </dialog>
  );
}

function Row({ label, value, note, bar }: { label: string; value: string; note: string; bar?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3"><span className="text-sm text-muted">{label}</span><span className="font-semibold tabular-nums">{value}</span></div>
      {bar && <div className="mt-2">{bar}</div>}
      <div className="mt-2 text-xs text-muted">{note}</div>
    </div>
  );
}

function Morning({ label, values, index, signal }: { label: string; values: Readings; index: number; signal: "hrvMs" | "restingHeartRateBpm" }) {
  const value = values[index] ?? null;
  if (value === null) return <Row label={label} value="No reading" note="Garmin sent nothing for that day." />;
  const usual = usualAt(values, signal, index);
  if (!usual) return <Row label={label} value={formatReading(value, signal)} note="Too few earlier readings to know your usual." />;
  const [low, high] = usual;
  const words = { above: "Above", within: "Within", below: "Below" }[standing(value, low, high)];
  const note = `${words} your usual ${formatReading(low, signal)} to ${formatReading(high, signal)}`;
  return <Row label={label} value={formatReading(value, signal)} note={note} bar={<RangeBar value={value} low={low} high={high} color="heart" label={note} />} />;
}
