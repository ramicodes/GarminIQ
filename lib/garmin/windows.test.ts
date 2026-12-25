import assert from "node:assert/strict";
import test from "node:test";
import { addDays } from "../dates";
import { recentRangeStart, splitWindows } from "./runner";

test("covers a range exactly once in windows of at most 28 days", () => {
  const windows = splitWindows("2025-12-26", "2026-12-18");
  assert.equal(windows[0].start, "2025-12-26");
  assert.equal(windows.at(-1)?.end, "2026-12-18");
  windows.forEach(({ start, end }, index) => {
    assert.ok(end <= addDays(start, 27));
    if (index) assert.equal(start, addDays(windows[index - 1].end, 1));
  });
  assert.deepEqual(splitWindows("2026-12-18", "2026-12-18"), [{ start: "2026-12-18", end: "2026-12-18" }]);
});

test("re-reads recent days and reaches back after an absence", () => {
  assert.equal(recentRangeStart("2026-12-25", null), "2026-12-19");
  assert.equal(recentRangeStart("2026-12-25", "2026-12-24"), "2026-12-19");
  assert.equal(recentRangeStart("2026-12-25", "2026-10-01"), "2026-10-01");
  assert.equal(recentRangeStart("2026-12-25", "2020-01-01"), "2025-12-26");
});
