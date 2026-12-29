import assert from "node:assert/strict";
import test from "node:test";
import { addDays, lastDays } from "./dates";
import type { GuideDay } from "./guide";
import { chooseWeek, lastFinishedWeek, mondayOf, SUMMARY_DAYS, summarizeWeek, type WeekActivity } from "./weekly";
import { goalText } from "./weekly-text";

const end = "2026-12-27"; // a Sunday
function steadyDays(): GuideDay[] {
  return lastDays(end, SUMMARY_DAYS).map((date, index) => ({
    date,
    hrvMs: 60 + (index % 3) - 1,
    restingHeartRateBpm: 50 + (index % 3) - 1,
    sleepScore: 80 + (index % 3) - 1,
    sleepDurationMin: 440 + 10 * ((index % 3) - 1),
    steps: 8000 + 100 * (index % 3),
    stressAvg: 30, spo2Avg: 97, bodyBattery: 60,
  }));
}
const run = (daysAgo: number, minutes = 60, type = "Running"): WeekActivity => ({ date: addDays(end, -daysAgo), type, minutes });
const week = (days: GuideDay[]) => days.slice(-7);

test("weeks run Monday to Sunday and only finished ones are shown", () => {
  assert.equal(mondayOf("2026-12-27"), "2026-12-21");
  assert.equal(mondayOf("2026-12-28"), "2026-12-28");
  assert.equal(lastFinishedWeek("2026-12-27"), "2026-12-14");
  assert.equal(lastFinishedWeek("2026-12-28"), "2026-12-21");
  const choose = (value: unknown, oldest: string | null = "2026-01-07") => chooseWeek(value, "2026-12-29", oldest);
  assert.equal(choose(undefined), "2026-12-21");
  assert.equal(choose("2026-12-10"), "2026-12-07");
  assert.equal(choose("2027-05-01"), "2026-12-21");
  assert.equal(choose("2001-01-01"), "2026-01-05");
  assert.equal(choose("2026-12-10", null), "2026-12-21");
  for (const bad of ["2026-02-31", "x", ["2026-12-07"], "2026-12-07; drop"]) assert.equal(choose(bad), "2026-12-21");
});

test("needs two agreeing signals before calling a week below usual", () => {
  assert.equal(summarizeWeek(steadyDays(), [], null).outlook, "usual");
  const days = steadyDays();
  for (const day of week(days)) day.hrvMs = 40;
  assert.equal(summarizeWeek(days, [], null).outlook, "one-below");
  for (const day of week(days)) day.restingHeartRateBpm = 60;
  assert.equal(summarizeWeek(days, [], null).outlook, "below");
  for (const day of week(days)) day.restingHeartRateBpm = 42;
  assert.equal(summarizeWeek(days, [], null).outlook, "mixed");
});

test("sleep score and time asleep count once", () => {
  const days = steadyDays();
  for (const day of week(days)) { day.sleepScore = 50; day.sleepDurationMin = 300; }
  assert.equal(summarizeWeek(days, [], null).outlook, "one-below");
});

test("too little data gives no verdict", () => {
  const days = steadyDays();
  for (const day of week(days)) { day.hrvMs = null; day.sleepScore = null; day.sleepDurationMin = null; }
  assert.equal(summarizeWeek(days, [], 40).outlook, "not-enough-data");
  assert.equal(summarizeWeek(days, [], 40).shortNights, null);
});

test("training is compared with the eight weeks before, inside the week's own days", () => {
  const before = Array.from({ length: 8 }, (_, index) => run(8 + index * 7, 100));
  const more = summarizeWeek(steadyDays(), [...before, run(0, 90), run(6, 60, "Strength Training"), run(-1, 500), run(7, 0)], 40);
  assert.equal(more.training.minutes, 150);
  assert.equal(more.training.sessions, 2);
  assert.equal(more.training.strengthDays, 1);
  assert.equal(more.training.longest?.minutes, 90);
  assert.equal(more.training.usualMinutes, 100);
  assert.equal(more.training.change, "more");
  assert.equal(summarizeWeek(steadyDays(), before, 40).training.change, "less");
  assert.equal(summarizeWeek(steadyDays(), [...before, run(0, 100)], 40).training.change, "usual");
  assert.equal(summarizeWeek(steadyDays(), [], 40).training.change, "usual");
});

test("weeks without the watch are not counted as weeks without training", () => {
  const days = steadyDays();
  for (const day of days.slice(0, -7 - 3 * 7)) { day.steps = null; day.restingHeartRateBpm = null; }
  assert.equal(summarizeWeek(days, [run(0)], 40).training.usualMinutes, null);
});

test("short nights use the guidance for the age", () => {
  const days = steadyDays();
  week(days)[0].sleepDurationMin = 400;
  assert.deepEqual(summarizeWeek(days, [], 40).shortNights, { nights: 1, of: 7, minimumMinutes: 420 });
  assert.equal(summarizeWeek(days, [], 15).shortNights?.nights, 7);
  assert.equal(summarizeWeek(days, [], null).shortNights, null);
});

test("the sleep goal asks for an age only when it is missing", () => {
  const text = (days: GuideDay[], ageYears: number | null) =>
    goalText(summarizeWeek(days, [], ageYears), { ageYears, sex: null, trainingBackground: null, goal: "sleep" }) ?? "";
  const unrecorded = steadyDays();
  for (const day of week(unrecorded)) day.sleepDurationMin = null;
  assert.match(text(steadyDays(), null), /^Add your age/);
  assert.match(text(unrecorded, null), /^Add your age/);
  assert.match(text(unrecorded, 40), /^No nights were recorded/);
  assert.match(text(steadyDays(), 40), /^Every recorded night/);
});
