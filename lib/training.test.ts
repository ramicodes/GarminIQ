import assert from "node:assert/strict";
import test from "node:test";
import { addDays } from "@/lib/dates";
import { comparableRuns, compareWithLastYear, formatPace, lastSevenDays, middleRange, monthlyBars, packSessions, similarSessions, sportOf, unpackSessions, weeklyBars, type Session } from "@/lib/training";

let id = 0;
const session = (day: string, over: Partial<Session> = {}): Session => ({
  id: String(id += 1), day, time: "06:00", type: "Running", sport: "run", minutes: 60, km: 10, heartRate: 150, maxHeartRate: 170,
  climb: 0, calories: 500, ...over,
});

test("Garmin types map to a sport family", () => {
  const cases = { "Trail Running": "run", "Treadmill Running": "run", "Indoor Cycling": "ride", "Mountain Biking": "ride", "Open Water Swimming": "swim", "Strength Training": "strength", Hiking: "walk", Walking: "walk", Yoga: "other", Trunk: "other" };
  for (const [type, sport] of Object.entries(cases)) assert.equal(sportOf(type), sport, type);
});

test("weeks run Monday to Sunday and the average uses the 8 weeks before", () => {
  // 2026-12-28 is a Monday.
  const sessions = [session("2026-12-27"), session("2026-12-28", { minutes: 30 }), session("2026-12-29", { sport: "ride", minutes: 20 })];
  const bars = weeklyBars(sessions, "2026-12-29", 3, "2026-01-01");
  assert.deepEqual(bars.map((bar) => [bar.start, bar.total]), [["2026-12-14", 0], ["2026-12-21", 60], ["2026-12-28", 50]]);
  assert.equal(bars[2].minutes.ride, 20);
  assert.equal(bars[2].average, 60 / 8);
  assert.equal(weeklyBars(sessions, "2026-12-29", 3, "2026-12-20")[2].average, null, "too little history");
});

test("months cover leap years and year ends without gaps", () => {
  const bars = monthlyBars([session("2024-02-29")], "2024-03-05", "2023-12-31");
  assert.deepEqual(bars.map((bar) => [bar.start, bar.end, bar.total]), [["2023-12-01", "2023-12-31", 0], ["2024-01-01", "2024-01-31", 0], ["2024-02-01", "2024-02-29", 60], ["2024-03-01", "2024-03-31", 0]]);
});

test("the last 7 days are compared with the weeks before them", () => {
  const today = "2026-12-29";
  const weekly = Array.from({ length: 9 }, (_, week) => session(addDays(today, -7 * week)));
  assert.deepEqual(lastSevenDays(weekly, today, "2026-01-01"), { minutes: 60, usual: 60, change: "usual" });
  assert.equal(lastSevenDays([...weekly, session(today)], today, "2026-01-01").change, "more");
  assert.equal(lastSevenDays(weekly, today, "2026-12-01").change, null);
});

test("runs are compared with the same season a year earlier, and only with enough of them", () => {
  const today = "2026-12-29";
  const now = Array.from({ length: 5 }, (_, index) => session(addDays(today, -index), { minutes: 50 }));
  const before = Array.from({ length: 5 }, (_, index) => session(addDays(today, -365 - index)));
  const runs = comparableRuns([...now, ...before, session(today, { heartRate: null }), session(today, { minutes: 200 })], 7, 12);
  assert.equal(runs.length, 10);
  assert.deepEqual(compareWithLastYear(runs, today), { now: { runs: 5, pace: 5, heartRate: 150 }, before: { runs: 5, pace: 6, heartRate: 150 } });
  assert.equal(compareWithLastYear(runs.slice(1), today), null);
});

test("similar sessions share the sport and are within a fifth of the length", () => {
  const target = session("2026-01-01");
  const list = [target, session("2026-01-02", { km: 12 }), session("2026-01-03", { km: 12.1 }), session("2026-01-04", { sport: "ride" }), session("2026-01-05", { km: null })];
  assert.deepEqual(similarSessions(target, list).map(({ day }) => day), ["2026-01-02"]);
  assert.equal(middleRange([1, 2, 3, 4]), null);
  assert.deepEqual(middleRange([0, 10, 20, 30, 40]), [4, 36]);
  assert.equal(formatPace(5.999), "6:00 /km");
});

test("sessions survive being packed for the page", () => {
  const sessions = [session("2026-12-29"), session("2026-12-28", { type: "Yoga", sport: "other", km: null, heartRate: null }), session("2026-12-27")];
  const packed = packSessions(sessions);
  assert.deepEqual(packed.types, ["Running", "Yoga"]);
  assert.deepEqual(unpackSessions(packed), sessions.map((item, index) => ({ ...item, id: String(index) })));
});
