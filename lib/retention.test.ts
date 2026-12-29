import assert from "node:assert/strict";
import test from "node:test";
import { localDateKey } from "./dates";
import { isRetentionDays, retentionCutoff, startOfDay } from "./retention";

test("a limit keeps exactly that many days including today", () => {
  assert.equal(retentionCutoff("2026-12-29", 90), "2026-10-01");
  assert.equal(retentionCutoff("2026-12-29", 365), "2025-12-30");
});

test("no limit, and any value that is not offered, delete nothing", () => {
  for (const value of [null, 0, 1, -90, 91, NaN]) assert.equal(retentionCutoff("2026-12-29", value), null);
  assert.equal(isRetentionDays(null), true);
  for (const value of [undefined, 0, "", "90", "none", [], {}]) assert.equal(isRetentionDays(value), false);
});

test("a day starts at local midnight, also when clocks change", () => {
  assert.equal(startOfDay("2026-12-29", "Asia/Dubai").toISOString(), "2026-12-28T20:00:00.000Z");
  assert.equal(startOfDay("2026-03-29", "Europe/London").toISOString(), "2026-03-29T00:00:00.000Z");
  assert.equal(startOfDay("2026-03-30", "Europe/London").toISOString(), "2026-03-29T23:00:00.000Z");
  assert.equal(startOfDay("2026-12-29", "America/Los_Angeles").toISOString(), "2026-12-29T08:00:00.000Z");
  const start = startOfDay("2026-12-29", "Pacific/Kiritimati");
  assert.equal(localDateKey(new Date(start.getTime() - 1), "Pacific/Kiritimati"), "2026-12-28");
});
