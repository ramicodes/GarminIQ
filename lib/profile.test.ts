import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateBmi,
  getAdultBmiCategory,
  getSleepRecommendation,
  validateProfileInput,
} from "./profile";

test("validates optional profile fields and retains supported decimal units", () => {
  assert.deepEqual(validateProfileInput({
    ageYears: "65",
    heightCm: "172.5",
    weightKg: "70.25",
  }), {
    ok: true,
    value: { ageYears: 65, heightCm: 172.5, weightKg: 70.25 },
  });
  assert.deepEqual(validateProfileInput({
    ageYears: "",
    heightCm: "",
    weightKg: "",
  }), {
    ok: true,
    value: { ageYears: null, heightCm: null, weightKg: null },
  });
});

test("rejects out-of-range values and non-integer age", () => {
  const result = validateProfileInput({
    ageYears: 19.5,
    heightCm: 251,
    weightKg: -1,
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.errors.ageYears);
    assert.ok(result.errors.heightCm);
    assert.ok(result.errors.weightKg);
  }
});

test("calculates BMI only when both profile measurements exist", () => {
  assert.equal(calculateBmi(175, 70), 70 / 1.75 ** 2);
  assert.equal(calculateBmi(null, 70), null);
  assert.equal(calculateBmi(175, null), null);
});

test("limits adult BMI categories to ages 20 and older", () => {
  assert.equal(getAdultBmiCategory(23, 19), null);
  assert.equal(getAdultBmiCategory(18, 30), "Below the adult reference range");
  assert.equal(getAdultBmiCategory(23, 30), "Within the adult reference range");
  assert.equal(getAdultBmiCategory(27, 30), "Above the adult reference range");
  assert.equal(getAdultBmiCategory(31, 30), "At or above the adult obesity screening threshold");
});

test("selects public sleep guidance by age and leaves missing age generic", () => {
  assert.equal(getSleepRecommendation(null), null);
  assert.equal(getSleepRecommendation(17), "8–10 hours for ages 13–17");
  assert.equal(getSleepRecommendation(18), "7 or more hours for ages 18–60");
  assert.equal(getSleepRecommendation(63), "7–9 hours for ages 61–64");
  assert.equal(getSleepRecommendation(70), "7–8 hours for ages 65 and older");
});

test("validates a supplied time zone and leaves an omitted one unchanged", () => {
  const result = validateProfileInput({ timeZone: "Europe/London" });
  assert.equal(result.ok && result.value.timeZone, "Europe/London");
  const omitted = validateProfileInput({});
  assert.equal(omitted.ok && "timeZone" in omitted.value, false);
  const invalid = validateProfileInput({ timeZone: "Mars/Olympus" });
  assert.ok(!invalid.ok && invalid.errors.timeZone);
});
