import type { PrismaClient } from "@prisma/client";
import { loadDailyRecords } from "@/lib/daily-records";
import { addDays, dateFromKey, dateToKey, formatDateKey } from "@/lib/dates";
import { loadExperiments, type StoredExperiment } from "@/lib/experiment-data";
import { answerExperiment, formatAverage, headline, LENGTHS, lastDay, measureName, neededChange, formatShift, type NewExperiment } from "@/lib/experiments";
import { describeSignal, formatGuideValue, formatUsualRange, GUIDE_SIGNALS, guideReading, isFavourable, type GuideDay, type GuideKey, type Shift } from "@/lib/guide";
import { loadHistory } from "@/lib/history-data";
import { PROFILE_CHOICES, minimumSleepMinutes, readGuidanceProfile, type GuidanceProfile } from "@/lib/profile";
import { computeReadiness, TYPICAL_SCORE, type Readiness } from "@/lib/readiness";
import { testRelationships, type Relationship } from "@/lib/relationships";
import { compareWithLastYear, comparableRuns, formatPace, lastSevenDays, RUN_DISTANCES, SPORT_LABEL, SPORTS, unpackSessions, type Session, type Sport } from "@/lib/training";
import { mondayOf } from "@/lib/weekly";
import { hours } from "@/lib/weekly-text";

/** Everything the assistant may look at. It is loaded once per question, for the signed-in account only. */
export interface AssistantData {
  today: string;
  timeZone: string;
  firstDay: string;
  ageYears: number | null;
  profile: GuidanceProfile;
  days: GuideDay[];
  sessions: Session[];
  training: ReadonlyMap<string, number>;
  readiness: Readiness;
  relationships: Relationship[];
  alerts: Array<{ date: string; title: string; detail: string }>;
  experiments: StoredExperiment[];
}

export async function loadAssistantData(database: PrismaClient, userId: string, now = new Date()): Promise<AssistantData | null> {
  const user = await database.user.findUnique({
    where: { id: userId },
    select: { timeZone: true, ageYears: true, sex: true, trainingBackground: true, goal: true },
  });
  if (!user) return null;
  const history = await loadHistory(database, userId, user.timeZone, now);
  const { today, firstDay, days, training } = history;
  const [records, alerts, experiments] = await Promise.all([
    loadDailyRecords(database, userId, user.timeZone, today),
    database.anomalyAlert.findMany({ where: { userId, status: "OPEN" }, orderBy: { date: "desc" }, take: 10, select: { date: true, title: true, detail: true } }),
    loadExperiments(database, userId, today),
  ]);
  return {
    today, firstDay, days, training, experiments,
    timeZone: user.timeZone,
    ageYears: user.ageYears,
    profile: readGuidanceProfile(user),
    sessions: unpackSessions(history.sessions),
    readiness: computeReadiness(records),
    relationships: testRelationships(records),
    alerts: alerts.map(({ date, ...alert }) => ({ ...alert, date: dateToKey(date) })),
  };
}

export const ASSISTANT_SIGNALS = ["hrvMs", "restingHeartRateBpm", "sleepDurationMin", "sleepScore", "stressAvg", "steps"] as const satisfies readonly GuideKey[];

const against = (shift: Shift, key: GuideKey) => {
  if (shift === "usual") return "within ordinary variation";
  return `clearly ${shift}, ${isFavourable(shift, key) ? "the favourable direction" : "the unfavourable direction"}`;
};

function signalLine(days: readonly GuideDay[], key: GuideKey): string {
  const { latest, week, usual, comparison, trend, yearAgo } = describeSignal(days, key);
  const show = (value: number) => formatGuideValue(value, key);
  return [
    `- ${GUIDE_SIGNALS[key].label}: latest ${latest ? `${show(latest.value)} on ${latest.date}` : "none in the past week"}`,
    week ? `7-day average ${show(week.value)} from ${week.readings} readings` : "too few readings for a 7-day average",
    usual ? `usual level ${show(usual.center)}, single days usually ${formatUsualRange(usual, key)}` : "not enough history for a usual range",
    comparison && `week against usual: ${against(comparison, key)}`,
    trend && `past 28 days ${show(trend.recent.value)} against ${show(trend.earlier.value)} in the 28 before: ${against(trend.change, key)}`,
    yearAgo && `same 28 days a year ago ${show(yearAgo.value)}`,
  ].filter(Boolean).join("; ");
}

function readinessText(readiness: Readiness): string {
  if (readiness.status === "learning") return `no score yet, ${readiness.readings} of ${readiness.needed} nights of history`;
  if (readiness.status === "missing") return `no score today, because these readings are missing for last night: ${readiness.missing.map((key) => GUIDE_SIGNALS[key].label).join(", ")}`;
  const parts = readiness.parts.filter(({ points }) => points !== null).map(({ key, points }) => `${GUIDE_SIGNALS[key].label} ${points! > 0 ? "+" : ""}${points}`);
  return `${readiness.score} out of 100, where a typical day for this person is ${TYPICAL_SCORE} (${parts.join(", ")} points)`;
}

function experimentLine(data: AssistantData, item: StoredExperiment): string {
  const plan = `"${item.change}", hoping ${measureName(item.measure)} goes ${item.hoped}, ${item.startDate} to ${item.stoppedOn ?? lastDay(item)}`;
  if (item.status === "stopped") return `- Stopped early, no answer: ${plan}`;
  if (item.status === "running") {
    const kept = item.checkIns.filter((checkIn) => checkIn.kept).length;
    return `- Running now, its answer is hidden until it ends: ${plan}; kept on ${kept} of ${item.checkIns.length} checked-in days`;
  }
  const answer = answerExperiment(data.days, data.training, item);
  const averages = answer.before !== null && answer.during !== null
    ? ` (average ${formatAverage(answer.before, item.measure)} before, ${formatAverage(answer.during, item.measure)} during)` : "";
  return `- Finished: ${plan}. Result: ${headline(item.measure, item.hoped, answer.direction)}${averages}`;
}

const VERDICTS: Record<Relationship["verdict"], string> = {
  "not-enough-data": "not enough data", "no-clear-link": "no clear link", weak: "weak link", moderate: "moderate link", strong: "strong link",
};

/** What the app already concludes about today, in the same words and by the same rules as its pages. */
export function describeToday(data: AssistantData): string {
  const { today, days, sessions, profile, ageYears } = data;
  const newest = days.findLast((day) => ASSISTANT_SIGNALS.some((key) => guideReading(day, key) !== null))?.date;
  const week = lastSevenDays(sessions, today, data.firstDay);
  const from = addDays(today, -6);
  const bySport = SPORTS.flatMap((sport) => {
    const own = sessions.filter((session) => session.sport === sport && session.day >= from && session.day <= today);
    return own.length ? [`${SPORT_LABEL[sport]} ${own.length} (${hours(own.reduce((sum, { minutes }) => sum + minutes, 0))})`] : [];
  });
  const runs = RUN_DISTANCES.flatMap(({ from: low, to, label }) => {
    const result = compareWithLastYear(comparableRuns(sessions, low, to), today);
    return result ? [`- Runs of ${label}, past 90 days against the same 90 days a year earlier: ${formatPace(result.now.pace)} at ${Math.round(result.now.heartRate)} bpm (${result.now.runs} runs) against ${formatPace(result.before.pace)} at ${Math.round(result.before.heartRate)} bpm (${result.before.runs} runs)`] : [];
  });
  const minimumSleep = minimumSleepMinutes(ageYears);
  const choice = <Field extends keyof GuidanceProfile>(field: Field) =>
    profile[field] === null ? "not given" : (PROFILE_CHOICES[field] as Record<string, string>)[profile[field]];
  const list = (items: string[], none: string) => (items.length ? items.join("\n") : none);

  return [
    `Today is ${formatDateKey(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} (${today}), time zone ${data.timeZone}.`,
    newest ? `Records run from ${data.firstDay} to ${newest}.` : "No readings are stored yet.",
    `Profile: age ${ageYears ?? "not given"}; sex ${choice("sex")}; training background ${choice("trainingBackground")}; main goal ${choice("goal")}.${minimumSleep ? ` Public guidance for this age is at least ${hours(minimumSleep)} of sleep.` : ""}`,
    `\n${data.readiness.kind === "recovery" ? "Recovery trend (resting heart rate and time asleep only, as no HRV or sleep score arrives)" : "Readiness"}: ${readinessText(data.readiness)}.`,
    `\nReadings:\n${ASSISTANT_SIGNALS.map((key) => signalLine(days, key)).join("\n")}`,
    `\nTraining in the past 7 days: ${hours(week.minutes)}${bySport.length ? `: ${bySport.join(", ")}` : ""}. ${week.usual === null ? "Too little history for a usual week." : `The 8 weeks before averaged ${hours(week.usual)} a week, so this is ${week.change === "usual" ? "similar" : `clearly ${week.change}`}.`}`,
    runs.length ? runs.join("\n") : null,
    `\nOpen alerts:\n${list(data.alerts.map(({ date, title, detail }) => `- ${date}: ${title}. ${detail}`), "None.")}`,
    `\nPatterns tested over the past year (a link is not a cause):\n${data.relationships.map(({ title, verdict, difference, outcome }) =>
      `- ${title}: ${VERDICTS[verdict]}${difference !== null && !["not-enough-data", "no-clear-link"].includes(verdict) ? `; ${formatShift(difference, outcome)} ${difference < 0 ? "lower" : "higher"} after the highest quarter of days than the lowest` : ""}`).join("\n")}`,
    `\nExperiments:\n${list(data.experiments.slice(0, 10).map((item) => experimentLine(data, item)), "None so far.")}`,
  ].filter((line) => line !== null).join("\n");
}

export const MAX_DAILY_ROWS = 62;
export const MAX_PERIODS = 60;
export const MAX_SESSIONS = 60;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Limits a requested range to stored days, or says what is wrong with it. */
function readRange(data: AssistantData, from: string, to: string): { from: string; to: string } | { error: string } {
  for (const day of [from, to]) {
    if (!DAY.test(day) || Number.isNaN(dateFromKey(day).getTime()) || dateToKey(dateFromKey(day)) !== day) return { error: `"${day}" is not a calendar day written as YYYY-MM-DD.` };
  }
  if (from > to) return { error: "The first day is after the last day." };
  if (to < data.firstDay || from > data.today) return { error: `Nothing is stored for those days. Records run from ${data.firstDay} to ${data.today}.` };
  return { from: from < data.firstDay ? data.firstDay : from, to: to > data.today ? data.today : to };
}

const cell = (value: number | null, key: GuideKey) => (value === null ? "-" : formatGuideValue(value, key));
const HEADINGS = ASSISTANT_SIGNALS.map((key) => GUIDE_SIGNALS[key].label).join(" | ");

export function dailyReadings(data: AssistantData, input: { from: string; to: string }): string {
  const range = readRange(data, input.from, input.to);
  if ("error" in range) return range.error;
  const rows = data.days.filter(({ date }) => date >= range.from && date <= range.to);
  const shown = rows.slice(-MAX_DAILY_ROWS);
  return [
    rows.length > shown.length ? `Only the last ${MAX_DAILY_ROWS} of these ${rows.length} days are listed. Use averages for longer periods.` : null,
    `Day | ${HEADINGS} | Training minutes ("-" means no reading, not zero)`,
    ...shown.map((day) => `${day.date} | ${ASSISTANT_SIGNALS.map((key) => cell(guideReading(day, key), key)).join(" | ")} | ${data.training.get(day.date) ?? 0}`),
    range.to === data.today ? "Today's steps, stress and training are not finished yet." : null,
  ].filter((line) => line !== null).join("\n");
}

export const PERIODS = ["week", "month", "year"] as const;
export type Period = (typeof PERIODS)[number];
const periodStart: Record<Period, (day: string) => string> = {
  week: mondayOf,
  month: (day) => `${day.slice(0, 7)}-01`,
  year: (day) => `${day.slice(0, 4)}-01-01`,
};

export function periodAverages(data: AssistantData, input: { from: string; to: string; by: Period }): string {
  const range = readRange(data, input.from, input.to);
  if ("error" in range) return range.error;
  const start = periodStart[input.by];
  const groups = new Map<string, { days: GuideDay[]; sessions: Session[] }>();
  for (const day of data.days) {
    if (day.date < range.from || day.date > range.to) continue;
    const key = start(day.date);
    const group = groups.get(key) ?? { days: [], sessions: [] };
    group.days.push(day);
    groups.set(key, group);
  }
  for (const session of data.sessions) if (session.day >= range.from && session.day <= range.to) groups.get(start(session.day))?.sessions.push(session);
  const all = [...groups];
  const shown = all.slice(-MAX_PERIODS);
  const average = (days: GuideDay[], key: GuideKey) => {
    const values = days.flatMap((day) => guideReading(day, key) ?? []);
    return values.length ? `${formatGuideValue(values.reduce((sum, value) => sum + value, 0) / values.length, key)} (${values.length})` : "-";
  };
  return [
    all.length > shown.length ? `Only the last ${MAX_PERIODS} of these ${all.length} periods are listed.` : null,
    `${input.by} from | days | ${HEADINGS} | Sessions | Training | Running distance. Number of readings in brackets.`,
    ...shown.map(([key, { days, sessions }]) => {
      const km = sessions.reduce((sum, { sport, km: distance }) => sum + (sport === "run" ? distance ?? 0 : 0), 0);
      return `${key < range.from ? range.from : key} | ${days.length} | ${ASSISTANT_SIGNALS.map((name) => average(days, name)).join(" | ")} | ${sessions.length} | ${hours(sessions.reduce((sum, { minutes }) => sum + minutes, 0))} | ${km.toFixed(1)} km`;
    }),
  ].filter((line) => line !== null).join("\n");
}

export function listSessions(data: AssistantData, input: { from: string; to: string; sport?: Sport }): string {
  const range = readRange(data, input.from, input.to);
  if ("error" in range) return range.error;
  const found = data.sessions.filter(({ day, sport }) => day >= range.from && day <= range.to && (!input.sport || sport === input.sport));
  if (!found.length) return "No sessions were recorded in that period.";
  const shown = [...found].sort((a, b) => `${b.day}${b.time}`.localeCompare(`${a.day}${a.time}`)).slice(0, MAX_SESSIONS);
  return [
    `${found.length} sessions${found.length > shown.length ? `, newest ${MAX_SESSIONS} listed` : ""}. Start | Type | Time | Distance | Pace | Average heart rate | Highest heart rate | Climb`,
    ...shown.map(({ day, time, type, sport, minutes, km, heartRate, maxHeartRate, climb }) => [
      `${day} ${time}`, type, hours(minutes), km ? `${km} km` : "-", sport === "run" && km ? formatPace(minutes / km) : "-",
      heartRate ? `${heartRate} bpm` : "-", maxHeartRate ? `${maxHeartRate} bpm` : "-", climb === null ? "-" : `${climb} m`,
    ].join(" | ")),
  ].join("\n");
}

/** How large a change this person would need to see, so the assistant doesn't propose a test that can't answer. */
export function experimentOutlook(data: AssistantData, { measure, days }: Pick<NewExperiment, "measure" | "days">): string {
  const lengths = LENGTHS.map((length) => {
    const need = neededChange(data.days, measure, length, data.today);
    return need === null ? null : `${length / 7} weeks: about ${formatShift(need, measure)}`;
  }).filter((item) => item !== null);
  const running = data.experiments.find(({ status }) => status === "running");
  return [
    "A card with this experiment is now shown under your answer. Nothing is saved unless the person starts it there.",
    lengths.length
      ? `To stand out from their ordinary swings, ${measureName(measure)} has to move by ${lengths.join("; ")}. You suggested ${days / 7} weeks.`
      : `There are too few recent ${measureName(measure)} readings to judge a result yet. Say so.`,
    running ? `They must first finish or stop the running experiment "${running.change}". Say so.` : null,
  ].filter(Boolean).join(" ");
}
