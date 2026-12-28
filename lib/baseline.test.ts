import assert from "node:assert/strict";
import test from "node:test";
import { baselineBefore, favourableDeviation, formatReading, plausibleReading } from "./baseline";
import { ordinaryDays } from "./test-days";

test("needs 21 usable readings and reports how many it used", () => {
  const days = ordinaryDays(90);
  assert.equal(baselineBefore(days, 20, "hrvMs"), null);
  assert.equal(baselineBefore(days, 21, "hrvMs")?.readings, 21);
  assert.equal(baselineBefore(days, 90, "hrvMs")?.readings, 60);
  const sparse = days.map((day, index) => (index % 4 ? { ...day, hrvMs: null } : day));
  assert.equal(baselineBefore(sparse, 89, "hrvMs"), null);
});

test("excludes the day being judged", () => {
  const days = ordinaryDays(61);
  const before = baselineBefore(days, 60, "restingHeartRateBpm");
  days[60] = { ...days[60], restingHeartRateBpm: 110 };
  assert.deepEqual(baselineBefore(days, 60, "restingHeartRateBpm"), before);
});

test("faulty readings do not move the baseline", () => {
  const days = ordinaryDays(60);
  const clean = baselineBefore(days, 60, "restingHeartRateBpm")!;
  const stuck = days.map((day, index) => (index % 10 === 0 ? { ...day, restingHeartRateBpm: 184 } : day));
  assert.equal(plausibleReading(stuck[0], "restingHeartRateBpm"), null);
  const ignored = baselineBefore(stuck, 60, "restingHeartRateBpm")!;
  assert.equal(ignored.readings, 54);
  assert.ok(Math.abs(ignored.center - clean.center) <= 1);

  // Wrong but believable values are left out as outliers.
  const wrong = days.map((day, index) => (index % 10 === 0 ? { ...day, restingHeartRateBpm: 105 } : day));
  const absorbed = baselineBefore(wrong, 60, "restingHeartRateBpm")!;
  assert.equal(absorbed.readings, 54);
  assert.ok(Math.abs(absorbed.center - clean.center) <= 1);
  assert.ok(absorbed.high < clean.high + 3);
});

test("a very steady history keeps a sensible minimum range", () => {
  const days = ordinaryDays(60).map((day) => ({ ...day, restingHeartRateBpm: 50 }));
  const baseline = baselineBefore(days, 60, "restingHeartRateBpm")!;
  assert.equal(baseline.spread, 1.5);
  assert.ok(Math.abs(favourableDeviation(51, baseline, "restingHeartRateBpm")) < 1);
  assert.ok(favourableDeviation(45, baseline, "restingHeartRateBpm") > 0, "a lower heart rate is favourable");
});

test("formats minutes without showing 60", () => {
  assert.equal(formatReading(419.6, "sleepDurationMin"), "7h 00m");
  assert.equal(formatReading(425, "sleepDurationMin"), "7h 05m");
});
