import assert from "node:assert/strict";
import test from "node:test";
import { findAlerts } from "./alerts";
import type { DayRecord } from "./baseline";
import { ordinaryDays } from "./test-days";

const change = (days: DayRecord[], from: number, to: number, update: (day: DayRecord) => Partial<DayRecord>) =>
  days.map((day, index) => (index >= from && index < to ? { ...day, ...update(day) } : day));
const active = (days: DayRecord[]) => findAlerts(days).filter((alert) => alert.active);

test("the poor night from the review raises one high alert", () => {
  const days = change(ordinaryDays(90), 89, 90, () => ({ sleepScore: 31, hrvMs: 22, restingHeartRateBpm: 82 }));
  const alerts = active(days).filter((alert) => alert.type === "UNUSUAL_NIGHT");
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].severity, "HIGH");
  assert.equal(alerts[0].date, "2026-12-24");
  assert.match(alerts[0].detail, /^HRV 22 ms \(usually \d+ ms\), resting heart rate 82 bpm/);
});

test("one odd or impossible reading raises nothing", () => {
  const steady = ordinaryDays(90).map((day) => ({ ...day, hrvMs: 60, sleepScore: 80, sleepDurationMin: 430, restingHeartRateBpm: 50 }));
  for (const update of [{ restingHeartRateBpm: 110 }, { restingHeartRateBpm: 184 }, { hrvMs: 15 }, { sleepScore: 20, sleepDurationMin: 120 }]) {
    assert.deepEqual(findAlerts(change(steady, 80, 81, () => update)), []);
  }
});

test("a sustained change is one alert that ends when readings recover", () => {
  const days = change(ordinaryDays(130), 90, 104, (day) => ({ hrvMs: Math.round(day.hrvMs! * 0.75) }));
  const during = active(days.slice(0, 104)).filter((alert) => alert.type === "SUSTAINED_LOW_HRV");
  assert.equal(during.length, 1);
  assert.match(during[0].detail, /7-day median HRV was \d+ ms, against your usual \d+ ms/);
  const later = findAlerts(days).filter((alert) => alert.type === "SUSTAINED_LOW_HRV" && alert.date === during[0].date);
  assert.equal(later.length, 1);
  assert.equal(later[0].active, false);
});

test("a steady low level and a favourable change raise nothing", () => {
  const low = ordinaryDays(120).map((day) => ({ ...day, hrvMs: 30, restingHeartRateBpm: 50, sleepDurationMin: 430, sleepScore: 80 }));
  assert.deepEqual(findAlerts(low), []);
  assert.deepEqual(findAlerts(change(low, 100, 120, () => ({ hrvMs: 45, restingHeartRateBpm: 44 }))), []);
});

test("missing nights and a short history raise nothing", () => {
  const steady = ordinaryDays(90).map((day) => ({ ...day, hrvMs: 60, sleepScore: 80, sleepDurationMin: 430, restingHeartRateBpm: 50 }));
  assert.deepEqual(findAlerts(change(steady, 85, 90, () => ({ hrvMs: null, sleepScore: null, sleepDurationMin: null }))), []);
  assert.deepEqual(findAlerts(change(ordinaryDays(15), 14, 15, () => ({ hrvMs: 10, restingHeartRateBpm: 90 }))), []);
  assert.deepEqual(findAlerts([]), []);
});

test("ordinary variation rarely raises an alert", () => {
  let alerts = 0;
  for (let seed = 1; seed <= 10; seed += 1) alerts += findAlerts(ordinaryDays(365, seed)).length;
  assert.ok(alerts / 10 <= 4, `${alerts / 10} alerts per ordinary year`);
});
