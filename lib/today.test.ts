import assert from "node:assert/strict";
import test from "node:test";
import { computeReadiness } from "@/lib/readiness";
import { buildHistory, HISTORY_DAYS, standing } from "@/lib/today";
import type { DayRecord } from "@/lib/baseline";
import { addDays } from "@/lib/dates";

const days: DayRecord[] = Array.from({ length: 150 }, (_, index) => ({
  date: addDays("2026-01-01", index), hrvMs: index === 140 ? null : 60 + (index % 7), restingHeartRateBpm: 50 + (index % 3),
  sleepScore: 80 + (index % 5), sleepDurationMin: 430 + (index % 40), trainingMinutes: 0,
}));

test("each past day is scored only against the days before it", () => {
  const history = buildHistory(days);
  assert.equal(history.length, HISTORY_DAYS);
  assert.equal(history.at(-1)!.date, days.at(-1)!.date);
  const today = computeReadiness(days);
  assert.equal(history.at(-1)!.score, today.status === "scored" ? today.score : null);
  const changedLater = buildHistory(days.map((day, index) => (index > 100 ? { ...day, hrvMs: 200 } : day)));
  assert.equal(changedLater[5].score, history[5].score);
});

test("a day without a required reading has no score", () => {
  assert.equal(buildHistory(days).find((day) => day.date === days[140].date)!.score, null);
});

test("a reading on the edge of the usual range is within it", () => {
  assert.deepEqual([standing(56, 56, 86), standing(86, 56, 86), standing(87, 56, 86), standing(55, 56, 86)], ["within", "within", "above", "below"]);
});
