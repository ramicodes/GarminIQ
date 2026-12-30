import assert from "node:assert/strict";
import test from "node:test";
import { kmPerWeek, milestoneOf, openingYear, runningYears, yearChange, yearInsight } from "@/lib/running-years";
import type { Session } from "@/lib/training";

let id = 0;
const run = (day: string, km: number | null, over: Partial<Session> = {}): Session => ({
  id: String(id += 1), day, time: "06:00", type: "Running", sport: "run", minutes: 60, km, heartRate: 150, maxHeartRate: 170, climb: 0, calories: 500, ...over,
});
const TODAY = "2026-12-30";
const FIRST = "2018-10-31";
const totals = (entries: Record<number, number>) => runningYears(Object.entries(entries).map(([year, km]) => run(`${year}-11-15`, km)), TODAY, FIRST);

test("years add up runs only and keep years without any", () => {
  const years = runningYears([
    run("2026-12-31", 99), run("2026-12-30", 10.6), run("2026-01-01", 5.6), run("2026-06-01", 40, { sport: "ride" }), run("2026-06-02", null),
    run("2024-12-31", 21), run("2024-12-30", 8),
  ], TODAY, "2024-03-01");
  assert.deepEqual(years.map(({ year, km, kmByToday, runs }) => [year, km, kmByToday, runs]), [[2024, 29, 8, 2], [2025, 0, 0, 0], [2026, 16, 16, 3]]);
  assert.deepEqual(years.map(({ recordsFrom }) => recordsFrom), ["2024-03-01", null, null]);
  assert.equal(years[0].longest?.km, 21);
  assert.equal(years[0].months[11], 29);
  assert.deepEqual(runningYears([run("2026-01-01", 40, { sport: "ride" })], TODAY, FIRST), []);
});

test("totals round down, without losing a kilometre to decimal errors", () => {
  assert.equal(totals({ 2026: 999.9 })[0].km, 999);
  assert.equal(runningYears(Array.from({ length: 10 }, () => run("2026-05-01", 0.1)), TODAY, FIRST)[0].km, 1);
});

test("the milestone is the highest round distance passed", () => {
  assert.deepEqual([99, 100, 999, 1000, 1300, 1999, 2600].map(milestoneOf), [null, 100, 750, 1000, 1000, 1500, 2500]);
});

test("a year is described by when its milestone was last passed", () => {
  const insight = (entries: Record<number, number>, voice: "you" | "me" = "you") => yearInsight(totals(entries), 2026, voice);
  assert.equal(insight({ 2019: 1100, 2020: 999, 2025: 700, 2026: 1300 }), "Your first year past 1,000 km since 2019.");
  assert.equal(insight({ 2019: 1100, 2026: 1300 }, "me"), "My first year past 1,000 km since 2019.");
  assert.equal(insight({ 2019: 900, 2026: 1300 }), "The first year you've passed 1,000 km.");
  assert.equal(insight({ 2025: 1100, 2026: 1300 }), "Your biggest year of running.");
  assert.equal(yearInsight(totals({ 2018: 500, 2019: 700, 2020: 900 }), 2019, "you"), "Your biggest year of running up to then.");
  assert.equal(insight({ 2023: 1500, 2024: 1400, 2025: 1100, 2026: 1300 }), "Your 4th year in a row past 1,000 km.");
  assert.equal(insight({ 2025: 1400, 2026: 1300 }, "me"), "My 2nd year in a row past 1,000 km.");
  assert.equal(insight({ 2026: 1300 }), null);
  assert.equal(insight({ 2025: 1000, 2026: 50 }), null);
});

test("an unfinished year is compared with the same date, and never with an incomplete one", () => {
  const years = runningYears([run("2026-03-01", 100), run("2025-03-01", 60), run("2025-09-01", 90), run("2024-05-01", 200)], "2026-06-30", "2024-04-01");
  assert.equal(yearChange(years, 2026, "2026-06-30"), "40 km more than by June 30 last year.");
  assert.equal(yearChange(years, 2025, "2026-06-30"), null);
  assert.equal(yearChange(runningYears([run("2026-03-01", 100), run("2025-03-01", 60), run("2024-05-01", 200)], TODAY, "2023-01-01"), 2025, TODAY), "140 km less than in 2024.");
});

test("January opens on the year that just ended", () => {
  const sessions = [run("2026-05-01", 10), run("2027-01-02", 5)];
  assert.equal(openingYear(runningYears(sessions, "2027-01-03", FIRST), "2027-01-03"), 2026);
  assert.equal(openingYear(runningYears(sessions, "2027-02-01", FIRST), "2027-02-01"), 2027);
  assert.equal(openingYear(runningYears(sessions.slice(0, 1), "2027-03-01", FIRST), "2027-03-01"), 2026);
});

test("the weekly average uses only the part of the year with records", () => {
  assert.equal(kmPerWeek({ ...totals({ 2026: 100 })[0], recordsFrom: null }, "2026-01-14"), 50);
  assert.equal(kmPerWeek({ ...totals({ 2018: 20 })[0], recordsFrom: "2018-12-18" }, TODAY), 10);
});
