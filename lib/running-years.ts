import { addDays, dateFromKey, formatDateKey } from "@/lib/dates";
import type { Session } from "@/lib/training";

export interface RunningYear {
  year: number;
  /** Whole kilometres, rounded down so that a total never claims a distance that wasn't reached. */
  km: number;
  /** The same, counting only runs up to today's day and month. */
  kmByToday: number;
  runs: number;
  minutes: number;
  longest: Session | null;
  months: number[];
  /** Set when records begin partway through this year, which makes its total incomplete. */
  recordsFrom: string | null;
}

// The small amount keeps 0.1 + 0.2 style errors from losing a kilometre.
const whole = (km: number) => Math.floor(km + 1e-6);

/** Every calendar year from the first recorded run to today, oldest first, including years without runs. */
export function runningYears(sessions: readonly Session[], today: string, firstDay: string): RunningYear[] {
  const runs = sessions.filter(({ sport, day }) => sport === "run" && day <= today);
  if (!runs.length) return [];
  const thisYear = Number(today.slice(0, 4));
  const firstYear = runs.reduce((first, { day }) => Math.min(first, Number(day.slice(0, 4))), thisYear);
  const years: RunningYear[] = Array.from({ length: thisYear - firstYear + 1 }, (_, index) => {
    const year = firstYear + index;
    return {
      year, km: 0, kmByToday: 0, runs: 0, minutes: 0, longest: null, months: Array<number>(12).fill(0),
      recordsFrom: firstDay > `${year}-01-01` && firstDay.startsWith(String(year)) ? firstDay : null,
    };
  });
  for (const run of runs) {
    const year = years[Number(run.day.slice(0, 4)) - firstYear];
    const km = run.km ?? 0;
    year.km += km;
    if (run.day.slice(5) <= today.slice(5)) year.kmByToday += km;
    year.runs += 1;
    year.minutes += run.minutes;
    year.months[Number(run.day.slice(5, 7)) - 1] += km;
    if (km > (year.longest?.km ?? 0)) year.longest = run;
  }
  return years.map((year) => ({ ...year, km: whole(year.km), kmByToday: whole(year.kmByToday) }));
}

/** January still opens on the year that just ended, because the new one has little to show. */
export function openingYear(years: readonly RunningYear[], today: string): number {
  const thisYear = Number(today.slice(0, 4));
  const withRuns = years.filter(({ km }) => km > 0);
  const last = withRuns.at(-1)?.year ?? thisYear;
  return today.slice(5, 7) === "01" && withRuns.some(({ year }) => year === thisYear - 1) ? thisYear - 1 : last;
}

/** The highest round distance passed: 100, 250, 500, 750, 1,000 and then every 500 km. */
export function milestoneOf(km: number): number | null {
  if (km >= 1000) return Math.floor(km / 500) * 500;
  return [750, 500, 250, 100].find((step) => km >= step) ?? null;
}

export const formatKm = (km: number) => `${km.toLocaleString("en")} km`;

const VOICES = { you: { my: "your", have: "you've" }, me: { my: "my", have: "I've" } } as const;
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** What makes a year stand out against the years before it, for the page ("you") or the shared picture ("me"). */
export function yearInsight(years: readonly RunningYear[], year: number, voice: keyof typeof VOICES): string | null {
  const { my, have } = VOICES[voice];
  const chosen = years.find((item) => item.year === year);
  const earlier = years.filter((item) => item.year < year);
  const milestone = chosen ? milestoneOf(chosen.km) : null;
  if (!chosen || !milestone || !earlier.length) return null;
  const last = earlier.findLast(({ km }) => km >= milestone);
  if (!last) return `The first year ${have} passed ${formatKm(milestone)}.`;
  if (last.year < year - 1) return `${capital(my)} first year past ${formatKm(milestone)} since ${last.year}.`;
  if (earlier.every(({ km }) => km < chosen.km)) return `${capital(my)} biggest year of running${years.every((item) => item.year <= year || item.km < chosen.km) ? "" : " up to then"}.`;
  let streak = 1;
  while (earlier.at(-streak)! && earlier.at(-streak)!.km >= milestone) streak += 1;
  return `${capital(my)} ${ordinal(streak)} year in a row past ${formatKm(milestone)}.`;
}

function ordinal(value: number) {
  const suffix = value % 100 >= 11 && value % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[value % 10] ?? "th";
  return `${value}${suffix}`;
}

/** Against the year before. A year still under way is compared with the same date, not with a full year. */
export function yearChange(years: readonly RunningYear[], year: number, today: string): string | null {
  const chosen = years.find((item) => item.year === year);
  const before = years.find((item) => item.year === year - 1);
  if (!chosen || !before || before.recordsFrom || !before.km) return null;
  const current = today.startsWith(String(year));
  const difference = chosen.km - (current ? before.kmByToday : before.km);
  const against = current ? `by ${formatDateKey(today, { month: "long", day: "numeric" })} last year` : `in ${year - 1}`;
  if (!difference) return `The same distance as ${against}.`;
  return `${formatKm(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than ${against}.`;
}

/** Average distance a week over the part of the year that has passed and has records. */
export function kmPerWeek({ year, km, recordsFrom }: RunningYear, today: string): number {
  const start = recordsFrom ?? `${year}-01-01`;
  const end = today.startsWith(String(year)) ? today : `${year}-12-31`;
  const days = (dateFromKey(addDays(end, 1)).getTime() - dateFromKey(start).getTime()) / 86_400_000;
  return km / Math.max(1, days / 7);
}

export const MARATHON_KM = 42.195;

export const monthName = (month: number) => formatDateKey(`2024-${String(month + 1).padStart(2, "0")}-01`, { month: "long" });
