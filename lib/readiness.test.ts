import assert from "node:assert/strict";
import test from "node:test";
import { computeReadiness } from "./readiness";

const complete = { hrvMs: 60, sleepScore: 80, restingHeartRateBpm: 52, bodyBattery: 75 };

test("gives no readiness score without last night's sleep and HRV", () => {
  assert.equal(computeReadiness(null), null);
  assert.equal(computeReadiness({ ...complete, sleepScore: null }), null);
  assert.equal(computeReadiness({ ...complete, hrvMs: null }), null);
  assert.equal(computeReadiness({ hrvMs: null, sleepScore: null, restingHeartRateBpm: null, bodyBattery: 22 }), null);
});

test("scores available signals when sleep and HRV are present", () => {
  assert.equal(computeReadiness(complete), 72);
  assert.equal(computeReadiness({ ...complete, restingHeartRateBpm: null, bodyBattery: null }), 64);
});
