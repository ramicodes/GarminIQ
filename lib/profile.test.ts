import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateBmi,
  getAdultBmiCategory,
  getSleepRecommendation,
  minimumSleepMinutes,
  readGuidanceProfile,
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

test("accepts listed profile choices, clears blank ones and leaves omitted ones unchanged", () => {
  const saved = validateProfileInput({ sex: "female", trainingBackground: "", goal: null });
  assert.ok(saved.ok);
  assert.equal(saved.value.sex, "female");
  assert.equal(saved.value.trainingBackground, null);
  assert.equal(saved.value.goal, null);
  const omitted = validateProfileInput({});
  assert.ok(omitted.ok && !("sex" in omitted.value) && !("goal" in omitted.value));
  for (const goal of ["win", "toString", 3, {}]) {
    const invalid = validateProfileInput({ goal });
    assert.ok(!invalid.ok && invalid.errors.goal);
  }
});

test("ignores stored choices that are no longer offered", () => {
  assert.deepEqual(readGuidanceProfile({ sex: "male", trainingBackground: "elite", goal: null }), {
    sex: "male", trainingBackground: null, goal: null,
  });
  assert.deepEqual(readGuidanceProfile(null), { sex: null, trainingBackground: null, goal: null });
});

test("uses the lower end of the sleep guidance for an age", () => {
  assert.equal(minimumSleepMinutes(null), null);
  assert.equal(minimumSleepMinutes(16), 480);
  assert.equal(minimumSleepMinutes(40), 420);
  assert.equal(minimumSleepMinutes(70), 420);
});
