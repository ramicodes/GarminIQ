import assert from "node:assert/strict";
import test from "node:test";
import { averageAvailable } from "./metric-guide";

test("averages only available finite readings and keeps an empty baseline unknown", () => {
  assert.equal(averageAvailable([]), null);
  assert.equal(averageAvailable([null, null]), null);
  assert.equal(averageAvailable([10, null, 20]), 15);
  assert.equal(averageAvailable([10, Number.NaN, Number.POSITIVE_INFINITY]), 10);
});
