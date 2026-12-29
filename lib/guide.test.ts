import assert from "node:assert/strict";
import test from "node:test";
import { lastDays } from "./dates";
import { describeSignal, formatGuideValue, formatUsualRange, isFavourable, type GuideDay } from "./guide";
import { noise, ordinaryDays } from "./test-days";

function guideDays(count: number, seed = 1): GuideDay[] {
  const next = noise(seed + 1000);
  return ordinaryDays(count, seed).map((day) => ({
    date: day.date,
    hrvMs: day.hrvMs,
    restingHeartRateBpm: day.restingHeartRateBpm,
    sleepScore: day.sleepScore,
    sleepDurationMin: day.sleepDurationMin,
    steps: Math.max(1, Math.round(8000 + 1500 * next())),
    stressAvg: Math.max(1, Math.round(30 + 5 * next())),
    spo2Avg: Math.min(100, 97 + 0.5 * next()),
    bodyBattery: 60,
  }));
}

test("compares the week with the 60 days before it, not with itself", () => {
  const days = guideDays(400);
  for (const day of days.slice(-7)) day.restingHeartRateBpm = 58;
  const signal = describeSignal(days, "restingHeartRateBpm");
  assert.equal(signal.week?.value, 58);
  assert.equal(signal.usual?.readings, 60);
  assert.ok(Math.abs((signal.usual?.center ?? 0) - 50) < 1);
  assert.equal(signal.comparison, "higher");
  assert.equal(isFavourable("higher", "restingHeartRateBpm"), false);
  assert.equal(isFavourable("higher", "hrvMs"), true);
  assert.equal(isFavourable("usual", "hrvMs"), null);
});

test("ordinary weeks are rarely called unusual", () => {
  let unusual = 0;
  const runs = 400;
  for (let seed = 1; seed <= runs; seed += 1) {
    if (describeSignal(guideDays(70, seed), "hrvMs").comparison !== "usual") unusual += 1;
  }
  assert.ok(unusual / runs < 0.1, `${unusual} of ${runs}`);
});

test("missing days are never zero and too few readings give no comparison", () => {
  const days = guideDays(400);
  for (const day of days.slice(-7, -3)) day.hrvMs = null;
  days[days.length - 1].hrvMs = 0;
  const signal = describeSignal(days, "hrvMs");
  assert.equal(signal.week, null);
  assert.equal(signal.comparison, null);
  assert.equal(signal.latest?.date, "2026-12-23");
  const empty = describeSignal(lastDays("2026-12-24", 394).map((date) => ({
    date, hrvMs: null, restingHeartRateBpm: null, sleepScore: null, sleepDurationMin: null,
    steps: null, stressAvg: null, spo2Avg: null, bodyBattery: null,
  })), "steps");
  assert.deepEqual([empty.latest, empty.week, empty.usual, empty.trend, empty.yearAgo], [null, null, null, null, null]);
  assert.ok(empty.weeks.every((value) => value === null));
});

test("today's unfinished steps are left out and Body Battery is not compared", () => {
  const days = guideDays(400);
  days[days.length - 1].steps = 12;
  assert.equal(describeSignal(days, "steps").latest?.date, "2026-12-23");
  const battery = describeSignal(days, "bodyBattery");
  assert.equal(battery.latest?.value, 60);
  assert.equal(battery.comparable, false);
  assert.equal(battery.usual, null);
});

test("reports a lasting change as a trend and finds the same weeks a year ago", () => {
  const days = guideDays(400);
  for (const day of days.slice(-28)) day.sleepDurationMin = 380;
  const signal = describeSignal(days, "sleepDurationMin");
  assert.equal(signal.trend?.change, "lower");
  assert.equal(signal.trend?.recent.value, 380);
  assert.ok(Math.abs((signal.yearAgo?.value ?? 0) - 430) < 25);
  assert.equal(signal.weeks.length, 26);
  assert.equal(signal.weeks.at(-1), 380);
});

test("formats values with units and keeps the range possible", () => {
  assert.equal(formatGuideValue(59.7, "sleepDurationMin"), "1h 00m");
  assert.equal(formatGuideValue(8123.4, "steps"), "8,123");
  const usual = { center: 98, low: 96, high: 101, scaledCenter: 98, spread: 2, readings: 30 };
  assert.equal(formatUsualRange(usual, "spo2Avg"), "96.0% to 100.0%");
});
