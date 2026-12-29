import assert from "node:assert/strict";
import test from "node:test";
import { collectGarminRecords, mergePayload } from "./records";

test("keeps whole Garmin rows inside the range and drops unusable ones", () => {
  const records = collectGarminRecords({
    dailySummaries: { data: [{ calendarDate: "2026-01-02", extra: { deep: 1 } }, { calendarDate: "2026-01-09" }, null] },
    sleepSummaries: [{ calendarDate: "2026-01-02", deepSleepSeconds: 4000 }],
    hrvSummaries: null,
    activities: [{ activityId: 7, laps: 3 }, { activityId: 7, laps: 4 }, { name: "no id" }],
  }, "2026-01-01", "2026-01-05");
  assert.deepEqual(records, [
    { source: "daily summaries", recordKey: "2026-01-02", payload: { calendarDate: "2026-01-02", extra: { deep: 1 } } },
    { source: "sleep", recordKey: "2026-01-02", payload: { calendarDate: "2026-01-02", deepSleepSeconds: 4000 } },
    { source: "activities", recordKey: "7", payload: { activityId: 7, laps: 4 } },
  ]);
});

test("a value Garmin no longer sends does not erase a stored one", () => {
  assert.deepEqual(
    mergePayload({ a: 1, nested: { b: 2, c: 3 }, list: [1], gone: 5 }, { a: null, nested: { b: 9 }, list: [], fresh: null }),
    { a: 1, nested: { b: 9, c: 3 }, list: [1], gone: 5, fresh: null },
  );
});
