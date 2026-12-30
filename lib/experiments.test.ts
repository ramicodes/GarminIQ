import assert from "node:assert/strict";
import test from "node:test";
import { addDays, lastDays } from "./dates";
import { answerDay, answerExperiment, formatShift, headline, neededChange, statusOf, validateExperiment, type ExperimentPlan } from "./experiments";
import type { GuideDay } from "./guide";
import { ordinaryDays } from "./test-days";

const END = "2026-12-24";
const guideDays = (count: number, seed = 1): GuideDay[] =>
  ordinaryDays(count, seed).map((day) => ({ ...day, steps: 8000, stressAvg: 30, spo2Avg: null, bodyBattery: null }));
/** A finished four-week experiment whose last night is the last day in the list. */
const plan: ExperimentPlan = { measure: "sleepDurationMin", hoped: "up", startDate: addDays(END, -28), days: 28, stoppedOn: null };
const shifted = (days: GuideDay[], minutes: number, from = addDays(plan.startDate, 1)) =>
  days.map((day) => (day.date >= from ? { ...day, sleepDurationMin: day.sleepDurationMin! + minutes } : day));
const answer = (days: GuideDay[], over: Partial<ExperimentPlan> = {}) => answerExperiment(days, new Map(), { ...plan, ...over });

test("the night after the first day is the first one counted", () => {
  const result = answer(shifted(guideDays(800), 60));
  assert.equal(result.firstDay, addDays(plan.startDate, 1 - 28));
  assert.equal(result.values.length, 56);
  assert.ok(result.during! - result.before! > 40);
  assert.equal(result.direction, "up");
  assert.equal(answer(shifted(guideDays(800), -60)).direction, "down");
});

test("a small shift gives no clear change", () => {
  assert.equal(answer(shifted(guideDays(800), 5)).direction, "none");
});

test("ordinary variation rarely looks like a change", () => {
  const found = Array.from({ length: 200 }, (_, seed) => answer(guideDays(400, seed + 1)).direction).filter((item) => item !== "none").length;
  assert.ok(found <= 10, `${found} of 200`);
});

test("a shift the person's own past often shows does not count, however large", () => {
  // Sleep that alternates between two levels every five weeks.
  const restless = guideDays(800).map((day, index) => ({ ...day, sleepDurationMin: day.sleepDurationMin! + (Math.floor(index / 35) % 2) * 60 }));
  const result = answer(shifted(restless.map((day, index) => (index >= 800 - 56 ? { ...day, sleepDurationMin: ordinaryDays(800)[index].sleepDurationMin } : day)), 45));
  assert.equal(result.direction, "none");
  assert.ok(result.asLarge > result.past.length / 10);
});

test("the past is compared only up to the start, so the experiment is never its own yardstick", () => {
  const days = guideDays(800);
  assert.deepEqual(answer(shifted(days, 200)).past, answer(days).past);
  assert.ok(answer(days).past.length > 90);
});

test("too few nights give no answer", () => {
  const from = addDays(plan.startDate, 1);
  const missing = shifted(guideDays(800), 90).map((day) => (day.date >= from && day.date < addDays(from, 15) ? { ...day, sleepDurationMin: null } : day));
  const result = answer(missing);
  assert.equal(result.direction, "few");
  assert.deepEqual(result.readings, { before: 28, during: 13, needed: 14 });
  assert.equal(answer(guideDays(30)).direction, "few", "no history before the start");
  assert.equal(answerExperiment([], new Map(), plan).direction, "few");
});

test("other readings and training are reported beside the answer", () => {
  const days = guideDays(800).map((day) => (day.date > plan.startDate ? { ...day, restingHeartRateBpm: day.restingHeartRateBpm! + 6 } : day));
  const training = new Map(lastDays(END, 60).map((day) => [day, day < plan.startDate ? 60 : 30]));
  const result = answerExperiment(days, training, plan);
  assert.equal(result.others.find(({ key }) => key === "restingHeartRateBpm")!.direction, "up");
  assert.equal(result.others.find(({ key }) => key === "hrvMs")!.direction, "none");
  assert.ok(result.others.every(({ key }) => key !== "sleepDurationMin"));
  assert.deepEqual(result.training, { before: 420, during: 210 });
});

test("the shift needed is known before starting, and is what the answer uses", () => {
  const days = guideDays(800);
  const needed = neededChange(days, "sleepDurationMin", 28, plan.startDate)!;
  assert.ok(needed > 15 && needed < 60, String(needed));
  assert.ok(neededChange(days, "hrvMs", 28, addDays(END, 1))! > 0, "also for a start today");
  assert.equal(neededChange(days.slice(-10), "hrvMs", 28, END), null);
  assert.equal(neededChange([], "hrvMs", 28, END), null);
});

test("the answer opens once the last night is complete", () => {
  assert.equal(answerDay(plan), addDays(END, 1));
  assert.equal(statusOf(plan, END), "running");
  assert.equal(statusOf(plan, addDays(END, 1)), "answered");
  assert.equal(answerDay({ ...plan, measure: "stressAvg" }), END);
  assert.equal(statusOf({ ...plan, stoppedOn: END }, addDays(END, 90)), "stopped");
});

test("only complete and sensible experiments are accepted", () => {
  const good = { change: "  No caffeine   after 2 PM ", measure: "hrvMs", hoped: "up", days: 28, startDate: END };
  assert.deepEqual(validateExperiment(good, END), { ok: true, value: { ...good, change: "No caffeine after 2 PM" } });
  for (const bad of [
    { change: " " }, { change: "x".repeat(81) }, { measure: "steps" }, { measure: "toString" }, { hoped: "good" }, { days: 7 },
    { startDate: addDays(END, 1) }, { startDate: "2025-01-01" }, { startDate: "2026-02-30" }, { startDate: "2026-13-45" }, { startDate: 5 },
  ]) assert.equal(validateExperiment({ ...good, ...bad }, END).ok, false, JSON.stringify(bad));
  assert.equal(validateExperiment(null, END).ok, false);
});

test("wording follows what the person hoped for", () => {
  assert.equal(headline("sleepDurationMin", "up", "up"), "Yes, you slept longer.");
  assert.equal(headline("restingHeartRateBpm", "down", "up"), "It went the other way: your resting heart rate rose.");
  assert.equal(headline("hrvMs", "up", "none"), "No clear change in your HRV.");
  assert.equal(formatShift(-46.4, "sleepDurationMin"), "46 minutes");
  assert.equal(formatShift(2.04, "hrvMs"), "2.0 ms");
});
