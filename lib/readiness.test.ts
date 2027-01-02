import assert from "node:assert/strict";
import test from "node:test";
import type { DayRecord } from "./baseline";
import { computeReadiness, TYPICAL_SCORE } from "./readiness";
import { ordinaryDays } from "./test-days";

const withToday = (days: DayRecord[], today: Partial<DayRecord>) => [...days.slice(0, -1), { ...days[days.length - 1], ...today }];
const scoreOf = (days: DayRecord[]) => {
  const result = computeReadiness(days);
  assert.equal(result.status, "scored");
  return result.status === "scored" ? result : assert.fail();
};

test("a steady low HRV is not penalised", () => {
  const steady = (hrvMs: number) => ordinaryDays(61).map((day) => ({ ...day, hrvMs, sleepScore: 80, restingHeartRateBpm: 50, sleepDurationMin: 430 }));
  assert.equal(scoreOf(steady(35)).score, TYPICAL_SCORE);
  assert.equal(scoreOf(steady(90)).score, TYPICAL_SCORE);
});

test("the points shown add up to the score", () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const { score, parts } = scoreOf(ordinaryDays(75, seed));
    assert.equal(score, TYPICAL_SCORE + parts.reduce((sum, part) => sum + (part.points ?? 0), 0));
  }
});

test("a poor night scores low and every signal lowers it", () => {
  const poor = scoreOf(withToday(ordinaryDays(75), { hrvMs: 22, sleepScore: 31, restingHeartRateBpm: 82, sleepDurationMin: 240 }));
  assert.equal(poor.score, 10);
  assert.ok(poor.parts.every((part) => part.points! < 0));
});

test("one odd reading has a limited effect, and an impossible one is not used", () => {
  const steady = ordinaryDays(75).map((day) => ({ ...day, hrvMs: 60, sleepScore: 80, sleepDurationMin: 430, restingHeartRateBpm: 50 }));
  assert.equal(scoreOf(withToday(steady, { restingHeartRateBpm: 110 })).score, 55);
  const faulty = scoreOf(withToday(steady, { restingHeartRateBpm: 184 }));
  assert.equal(faulty.score, TYPICAL_SCORE);
  assert.equal(faulty.parts.find((part) => part.key === "restingHeartRateBpm")?.points, null);
});

test("says what is missing instead of scoring partial data", () => {
  const days = ordinaryDays(75);
  const noHrv = computeReadiness(withToday(days, { hrvMs: null }));
  assert.deepEqual(noHrv.status === "missing" && noHrv.missing, ["hrvMs"]);
  const noNight = computeReadiness(withToday(days, { hrvMs: null, sleepScore: null, sleepDurationMin: null }));
  assert.deepEqual(noNight.status === "missing" && noNight.missing, ["hrvMs", "sleepScore"]);
  assert.equal(computeReadiness(withToday(days, { restingHeartRateBpm: null, sleepDurationMin: null })).status, "scored");
});

test("learns before scoring", () => {
  const early = computeReadiness(ordinaryDays(13));
  assert.deepEqual(early.status === "learning" && [early.readings, early.needed], [12, 21]);
  assert.equal(computeReadiness([]).status, "learning");
});

test("without any HRV or sleep score, a recovery trend is built from the other two readings", () => {
  const days = ordinaryDays(75).map((day) => ({ ...day, hrvMs: null, sleepScore: null }));
  const usual = scoreOf(days);
  assert.equal(usual.kind, "recovery");
  assert.deepEqual(usual.parts.map(({ key }) => key), ["restingHeartRateBpm", "sleepDurationMin"]);
  assert.equal(scoreOf(withToday(days, { restingHeartRateBpm: 110, sleepDurationMin: 60 })).score, 10);
  const missing = computeReadiness(withToday(days, { sleepDurationMin: null }));
  assert.deepEqual(missing.status === "missing" && missing.missing, ["sleepDurationMin"]);
});

test("one HRV reading in 60 days keeps the readiness score", () => {
  const days = ordinaryDays(75).map((day, index) => ({ ...day, hrvMs: index === 40 ? 55 : null, sleepScore: null }));
  assert.equal(computeReadiness(days).kind, "readiness");
  assert.equal(computeReadiness([]).kind, "readiness");
});
