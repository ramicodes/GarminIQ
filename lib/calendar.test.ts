import assert from "node:assert/strict";
import test from "node:test";
import { chooseDay, monthCells, shadeAgainstUsual, shiftMonth } from "@/lib/calendar";

test("the usual range fills the middle of the colour scale", () => {
  assert.deepEqual(shadeAgainstUsual(50, 40, 60), { level: 0.5, standing: "within" });
  assert.deepEqual(shadeAgainstUsual(40, 40, 60), { level: 0.25, standing: "within" });
  assert.deepEqual(shadeAgainstUsual(90, 40, 60), { level: 1, standing: "above" });
  assert.deepEqual(shadeAgainstUsual(0, 40, 60), { level: 0, standing: "below" });
  assert.equal(shadeAgainstUsual(50, null, null), null);
  assert.equal(shadeAgainstUsual(null, 40, 60), null);
});

test("months are laid out from Monday and include leap days", () => {
  const cells = monthCells("2024-02");
  assert.equal(cells.length % 7, 0);
  assert.equal(cells.indexOf("2024-02-01"), 3);
  assert.equal(cells.filter(Boolean).at(-1), "2024-02-29");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
});

test("a requested day must be real and inside the history", () => {
  assert.equal(chooseDay("2026-02-28", "2026-01-01", "2026-12-29"), "2026-02-28");
  for (const day of ["2026-02-30", "2025-12-31", "2026-12-30", "x", undefined]) assert.equal(chooseDay(day, "2026-01-01", "2026-12-29"), null);
});
