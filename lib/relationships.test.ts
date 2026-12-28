import assert from "node:assert/strict";
import test from "node:test";
import type { DayRecord } from "./baseline";
import { testRelationships } from "./relationships";
import { noise, ordinaryDays } from "./test-days";

const result = (days: DayRecord[], id: string) => testRelationships(days).find((item) => item.id === id)!;
/** Lowers the next night's HRV after training. */
const trainingLowersHrv = (days: DayRecord[]) => days.map((day, index) => ({
  ...day,
  hrvMs: index ? Math.round(day.hrvMs! - 0.15 * (days[index - 1].trainingMinutes! - 40)) : day.hrvMs,
}));

test("finds a real next-night effect with its direction and size", () => {
  const found = result(trainingLowersHrv(ordinaryDays(365)), "training-hrv");
  assert.equal(found.pairs, 364);
  assert.ok(["weak", "moderate", "strong"].includes(found.verdict), found.verdict);
  assert.ok(found.correlation! < 0 && found.interval![1] < 0);
  assert.ok(found.difference! < -3, `${found.difference}`);
});

test("unrelated readings are rarely called a link", () => {
  let claims = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    claims += testRelationships(ordinaryDays(365, seed)).some((item) => !["no-clear-link", "not-enough-data"].includes(item.verdict)) ? 1 : 0;
  }
  assert.ok(claims <= 12, `${claims} of 100 unrelated years claimed a link`);
});

test("unrelated readings that drift and persist are rarely called a link", () => {
  let claims = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    const next = noise(seed + 500);
    let a = 0;
    let b = 0;
    const days = ordinaryDays(365, seed).map((day, index) => {
      a = 0.7 * a + next();
      b = 0.7 * b + next();
      // Both follow the same slow seasonal rise.
      return { ...day, sleepDurationMin: Math.round(400 + index / 4 + 15 * a), hrvMs: Math.round(50 + index / 20 + 4 * b) };
    });
    claims += ["no-clear-link", "not-enough-data"].includes(result(days, "sleep-hrv").verdict) ? 0 : 1;
  }
  assert.ok(claims <= 6, `${claims} of 100 drifting years claimed a link`);
});

test("a few faulty readings do not create or hide a link", () => {
  const days = trainingLowersHrv(ordinaryDays(365)).map((day, index) => (index % 50 === 0 ? { ...day, hrvMs: 240 } : day));
  assert.ok(result(days, "training-hrv").correlation! < -0.2);
});

test("says when there is too little data", () => {
  const short = result(ordinaryDays(50), "training-hrv");
  assert.equal(short.verdict, "not-enough-data");
  assert.equal(short.correlation, null);
  assert.equal(short.pairs, 49);
  const constant = ordinaryDays(200).map((day) => ({ ...day, trainingMinutes: 0 }));
  assert.equal(result(constant, "training-hrv").verdict, "not-enough-data");
  assert.ok(testRelationships([]).every((item) => item.verdict === "not-enough-data"));
});
