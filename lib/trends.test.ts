import assert from "node:assert/strict";
import test from "node:test";
import { addDays } from "@/lib/dates";
import type { GuideDay } from "@/lib/guide";
import { buildTrendData, comparePeriods, MAX_DAILY_POINTS, trendPoints, usualAt } from "@/lib/trends";

const days = (count: number, hrv: (index: number) => number | null): GuideDay[] => Array.from({ length: count }, (_, index) => ({
  date: addDays("2024-01-01", index), hrvMs: hrv(index), restingHeartRateBpm: null, sleepScore: null, sleepDurationMin: null,
  steps: null, stressAvg: null, spo2Avg: null, bodyBattery: 90,
}));
const wave = (index: number) => 60 + (index % 5);

test("the usual range uses earlier days only and needs 21 readings", () => {
  const { hrvMs } = buildTrendData(days(40, (index) => (index === 39 ? 200 : wave(index))), new Map()).series;
  assert.equal(usualAt(hrvMs, "hrvMs", 20), null);
  const [low, high] = usualAt(hrvMs, "hrvMs", 21)!;
  assert.ok(low < 62 && high > 62);
  assert.ok(usualAt(hrvMs, "hrvMs", 39)![1] < 80, "the day itself is left out");
  assert.equal(usualAt(hrvMs, "hrvMs", 39), usualAt(hrvMs, "hrvMs", 39), "remembered");
});

test("a day without a reading stays empty and breaks the line", () => {
  const data = buildTrendData(days(60, (index) => (index === 50 ? null : wave(index))), new Map());
  const points = trendPoints(data, "hrvMs", 40, 59);
  assert.equal(points.length, 20);
  assert.equal(points[10].value, null);
  assert.equal(points[10].average, null);
  assert.ok(points[11].average !== null);
});

test("long windows become weekly averages that end on the newest day", () => {
  const count = MAX_DAILY_POINTS + 40;
  const data = buildTrendData(days(count, (index) => (index >= count - 7 && index < count - 2 ? null : wave(index))), new Map([[addDays("2024-01-01", count - 1), 45]]));
  const points = trendPoints(data, "hrvMs", 0, count - 1);
  assert.equal(points.at(-1)!.to, addDays("2024-01-01", count - 1));
  assert.equal(points.at(-1)!.from, addDays("2024-01-01", count - 7));
  assert.equal(points.at(-1)!.value, null, "two readings are too few for a week");
  assert.equal(points.at(-1)!.trainingMinutes, 45);
  assert.ok(points.at(-2)!.value !== null);
});

test("training is zero on a recorded day and unknown on an empty one", () => {
  const data = buildTrendData(days(3, (index) => (index === 1 ? null : 60)), new Map([["2024-01-03", 30]]));
  assert.deepEqual(data.trainingMinutes, [0, null, 30]);
});

test("periods are compared by average, and only when both are well covered", () => {
  const data = buildTrendData(days(60, (index) => (index < 30 ? 50 : 60)), new Map());
  assert.deepEqual(comparePeriods(data, "hrvMs", 30, 59), { average: 60, recorded: 30, days: 30, previous: 50 });
  assert.equal(comparePeriods(data, "hrvMs", 10, 59).previous, null, "no full period before it");
  const sparse = buildTrendData(days(60, (index) => (index < 30 && index % 3 ? null : 60)), new Map());
  assert.equal(comparePeriods(sparse, "hrvMs", 30, 59).previous, null);
});
