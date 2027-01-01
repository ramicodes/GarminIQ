import { findAlerts } from "@/lib/alerts";
import type { DayRecord } from "@/lib/baseline";
import { addDays, dateFromKey } from "@/lib/dates";
import type { Hoped, Measure } from "@/lib/experiments";

/**
 * An invented person for the public demo. Every value below is calculated here from fixed rules and
 * repeatable noise; nothing is read from the database or taken from a real account.
 * Days are counted back from today, so the demo always looks current.
 */
export const DEMO_NAME = "Alex";
export const DEMO_TIME_ZONE = "UTC";
const YEARS_BACK = 3;
const MINUTE_MS = 60_000;

export interface DemoMetric {
  date: Date;
  restingHeartRateBpm: number | null;
  hrvMs: number | null;
  sleepScore: number | null;
  sleepDurationMin: number | null;
  steps: number | null;
  activeCalories: number | null;
  stressAvg: number | null;
  bodyBattery: number | null;
  spo2Avg: number | null;
  weightKg: number | null;
}

export interface DemoActivity {
  id: string;
  garminActivityId: string;
  activityType: string;
  startedAt: Date;
  durationSeconds: number;
  distanceMeters: number | null;
  calories: number | null;
  averageHeartRateBpm: number | null;
  maxHeartRateBpm: number | null;
  aerobicTrainingEffect: number | null;
  elevationGainMeters: number | null;
}

/** Repeatable "random" number from 0 to 1 for one day and one purpose. */
function uniform(ago: number, purpose: number) {
  let hash = Math.imul(ago + 1, 0x9e3779b1) ^ Math.imul(purpose + 1, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39);
  return ((hash ^ (hash >>> 15)) >>> 0) / 2 ** 32;
}
/** Bell-shaped noise, cut at two and a half spreads so that only the planned night is unusual. */
function noise(ago: number, purpose: number) {
  const value = Math.sqrt(-2 * Math.log(1 - uniform(ago, purpose))) * Math.cos(2 * Math.PI * uniform(ago, purpose + 50));
  return Math.max(-2.5, Math.min(2.5, value));
}

/** When each change began, in days before today. */
const CAFFEINE_START = 75;
const SCREENS_START = 140;
const EASY_RUNS_START = 10;
const BAD_NIGHT = 4;
const isIll = (ago: number) => ago >= 196 && ago <= 205;
const watchOff = (ago: number) => ago > 14 && uniform(ago, 1) < 0.02;

interface Plan { type: string; km: number | null; minutes: number; heartRate: number; start: number; climb: number | null; load: number }

function planFor(weekday: number, ago: number, progress: number): Plan | null {
  if (isIll(ago) || uniform(ago, 2) < 0.24 - progress * 0.12) return null;
  const volume = (0.66 + progress * 0.42) * (1 + noise(ago, 3) * 0.08);
  const run = (km: number, pace: number, heartRate: number, load: number, start = 375): Plan => {
    const distance = km * volume;
    return {
      type: "Running", km: distance, minutes: distance * (pace - progress * 0.55 + noise(ago, 4) * 0.1),
      heartRate: heartRate + noise(ago, 5) * 2.5, start: start + Math.round(uniform(ago, 6) * 40), climb: distance * (4 + uniform(ago, 7) * 6), load,
    };
  };
  switch (weekday) {
    case 2: return run(9, 5.6, 158, 1.5);
    case 3: return { type: "Strength Training", km: null, minutes: 42 + noise(ago, 4) * 5, heartRate: 112 + noise(ago, 5) * 4, start: 1060, climb: null, load: 0.6 };
    case 4: return run(7.5, 6.3, 141, 0.8);
    case 5: return uniform(ago, 8) < 0.35 ? run(5, 6.4, 138, 0.5) : null;
    case 6: return run(15, 6.2, 147, 1.8, 340);
    case 0: {
      const km = 24 + noise(ago, 4) * 5;
      return uniform(ago, 8) < 0.5
        ? { type: "Cycling", km, minutes: km * 2.5, heartRate: 127 + noise(ago, 5) * 4, start: 480, climb: km * 7, load: 0.7 }
        : { type: "Walking", km: 5.5, minutes: 66 + noise(ago, 4) * 8, heartRate: 98 + noise(ago, 5) * 4, start: 560, climb: 35, load: 0.2 };
    }
    default: return null;
  }
}

function build(today: string) {
  const firstDay = `${Number(today.slice(0, 4)) - YEARS_BACK}-01-01`;
  const count = Math.round((dateFromKey(today).getTime() - dateFromKey(firstDay).getTime()) / 86_400_000) + 1;
  const metrics: DemoMetric[] = [];
  const activities: DemoActivity[] = [];
  const records: DayRecord[] = [];
  let loadBefore = 0;

  for (let ago = count - 1; ago >= 0; ago -= 1) {
    const day = addDays(today, -ago);
    const date = dateFromKey(day);
    const weekday = date.getUTCDay();
    const progress = 1 - ago / 1461;
    const drift = Math.sin(ago / 41) * 0.6 + Math.sin(ago / 17 + 1) * 0.4;
    // Today's session hasn't happened yet, whatever time the visitor arrives.
    const plan = ago === 0 ? null : planFor(weekday, ago, progress);

    let sleep = 418 + (weekday === 0 || weekday === 6 ? 16 : 0) + drift * 7 + noise(ago, 10) * 29 + (ago < CAFFEINE_START ? 39 : 0);
    let score = 78 + (sleep - 425) * 0.13 - loadBefore * 1.2 + noise(ago, 11) * 4;
    let hrv = 55 + progress * 9 - loadBefore * 4.4 + (sleep - 425) * 0.05 + drift * 2.5 + noise(ago, 12) * 4.6;
    let heart = 53.5 - progress * 4 + loadBefore * 1.35 - (sleep - 425) * 0.012 - drift * 0.7 + noise(ago, 13) * 1.2;
    let stress = 30 + loadBefore * 1.5 - drift * 2 + noise(ago, 14) * 4;
    if (isIll(ago)) { sleep -= 45; score -= 16; hrv -= 17; heart += 7; stress += 14; }
    if (ago === BAD_NIGHT) { sleep = 287; score = 43; hrv = 33; heart = 61; stress = 47; }
    if (ago === 0) { sleep = 489; score = 89; hrv = 69; heart = 47.6; stress = 22; }

    const off = watchOff(ago);
    const reading = (value: number) => (off ? null : Math.round(value));
    metrics.push({
      date,
      sleepDurationMin: reading(sleep), sleepScore: reading(Math.min(97, score)), hrvMs: reading(hrv), restingHeartRateBpm: reading(heart), stressAvg: reading(stress),
      steps: ago === 0 ? 3140 : Math.round(6900 + noise(ago, 15) * 1500 + (plan?.km && plan.type !== "Cycling" ? plan.km * 1050 : 0)),
      activeCalories: Math.round(310 + noise(ago, 16) * 60 + (plan ? plan.minutes * 8 : 0)),
      bodyBattery: reading(Math.min(100, 52 + score * 0.45)),
      spo2Avg: reading(96.4 + noise(ago, 17) * 0.7),
      weightKg: Math.round((71.5 - progress * 1.6 + drift * 0.3) * 10) / 10,
    });
    if (plan) {
      activities.push({
        id: `demo-${day}`, garminActivityId: `demo-${day}`, activityType: plan.type,
        startedAt: new Date(date.getTime() + plan.start * MINUTE_MS),
        durationSeconds: Math.round(plan.minutes * 60),
        distanceMeters: plan.km === null ? null : Math.round(plan.km * 1000),
        calories: Math.round(plan.minutes * plan.heartRate * 0.075),
        averageHeartRateBpm: Math.round(plan.heartRate),
        maxHeartRateBpm: Math.round(plan.heartRate + 14 + uniform(ago, 9) * 9),
        aerobicTrainingEffect: Math.round((1.8 + plan.load * 1.2) * 10) / 10,
        elevationGainMeters: plan.climb === null ? null : Math.round(plan.climb),
      });
    }
    const { hrvMs, restingHeartRateBpm, sleepScore, sleepDurationMin } = metrics.at(-1)!;
    records.push({ date: day, hrvMs, restingHeartRateBpm, sleepScore, sleepDurationMin, trainingMinutes: Math.round(plan?.minutes ?? 0) });
    loadBefore = plan?.load ?? 0;
  }

  // The app's own rules decide what deserves an alert.
  const alerts = findAlerts(records.slice(-365)).map(({ type, date, severity, title, detail, active }) => ({
    id: `demo-${type}-${date}`, type, severity, title, detail, date: dateFromKey(date), status: active ? "OPEN" : "RESOLVED",
  }));

  const experiment = (id: string, change: string, measure: Measure, hoped: Hoped, start: number, days: number, missed: Record<number, string[]>) => {
    const startDate = addDays(today, -start);
    return {
      id, change, measure, hoped, days, stoppedOn: null, startDate: dateFromKey(startDate), addedOn: dateFromKey(startDate),
      // Today is left open, so that visitors can try the check-in.
      checkIns: Array.from({ length: Math.min(days, start) }, (_, index) => ({
        date: dateFromKey(addDays(startDate, index)), kept: !(index in missed), notes: missed[index] ?? [],
      })),
    };
  };
  const experiments = [
    experiment("easy-runs", "Easy runs truly easy", "hrvMs", "up", EASY_RUNS_START, 28, { 6: ["Stressful day"] }),
    experiment("caffeine", "No caffeine after 2 PM", "sleepDurationMin", "up", CAFFEINE_START, 28, { 5: [], 13: ["Travelling"], 14: ["Travelling"] }),
    experiment("screens", "No screens in bed", "sleepScore", "up", SCREENS_START, 14, { 3: [], 9: ["Stressful day"] }),
  ];

  const user = {
    name: DEMO_NAME, timeZone: DEMO_TIME_ZONE, alertsCheckedThrough: dateFromKey(today),
    ageYears: 34, heightCm: 176, weightKg: 70, sex: "male", trainingBackground: "regular", goal: "endurance",
  };
  return { user, metrics, activities, alerts, experiments };
}

let latest: { today: string; data: ReturnType<typeof build> } | null = null;

export function demoData(today: string) {
  if (latest?.today !== today) latest = { today, data: build(today) };
  return latest.data;
}
