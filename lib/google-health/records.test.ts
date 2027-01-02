import assert from "node:assert/strict";
import test from "node:test";
import { sportOf } from "../training";
import { HealthReadings, replacedActivities, type HealthActivity } from "./records";

const from = (packageName?: string) => ({ platform: "HEALTH_CONNECT", application: packageName ? { packageName } : undefined });
const garmin = from("com.garmin.android.apps.connectmobile");
const night = (endTime: string, minutesAsleep: string, more = {}) =>
  ({ dataSource: garmin, sleep: { interval: { endTime, endUtcOffset: "14400s" }, summary: { minutesAsleep }, ...more } });
const steps = (count: string, startTime: string, endTime: string, dataSource = garmin) => ({
  dataSource,
  steps: { count, interval: { startTime: `2027-01-01T${startTime}Z`, endTime: `2027-01-01T${endTime}Z`, civilStartTime: { date: { year: 2027, month: 1, day: 1 } } } },
});

test("a night belongs to the local day it ends; the longest counts and naps don't", () => {
  const readings = new HealthReadings();
  readings.addSleep([
    night("2026-12-31T21:30:00Z", "400"), // 01:30 on 1 January in Dubai
    night("2027-01-01T04:00:00Z", "95"),
    night("2027-01-01T10:00:00Z", "900", { metadata: { nap: true } }),
    night("2027-01-02T03:00:00Z", "0"),
    night("not a time", "300"),
  ]);
  assert.deepEqual([...readings.days], [["2027-01-01", { sleepDurationMin: 400 }]]);
});

test("steps are added up from Garmin alone", () => {
  const readings = new HealthReadings();
  readings.addSteps([
    steps("120", "08:00:00", "08:01:00"), steps("30", "08:01:00", "08:02:00"),
    steps("500", "09:00:00", "09:01:00", from("com.google.android.apps.fitness")), steps("70", "10:00:00", "10:01:00", from("com.android.healthconnect.phone")),
    steps("9", "11:00:00", "11:01:00", from()), null, { steps: 4 },
  ]);
  readings.finish();
  assert.deepEqual(readings.days.get("2027-01-01"), { steps: 150 });
  assert.equal(readings.seen, 7);
});

test("steps reported twice for the same time count once", () => {
  const readings = new HealthReadings();
  readings.addSteps([steps("150", "00:00:00", "23:59:59"), steps("120", "08:00:00", "08:01:00"), steps("7", "12:00:00", "12:00:00")]);
  readings.addSteps([steps("30", "08:01:00", "08:02:00"), steps("120", "08:00:00", "08:01:00"), steps("60", "08:00:30", "08:01:30"), steps("7", "12:00:00", "12:00:00")]);
  readings.finish();
  assert.deepEqual(readings.days.get("2027-01-01"), { steps: 157 });
});

test("a workout recorded twice is kept once, and separate workouts stay", () => {
  const readings = new HealthReadings();
  const workout = (id: string, startTime: string, endTime: string) =>
    ({ name: `x/${id}`, dataSource: garmin, exercise: { interval: { startTime: `2027-01-01T${startTime}Z`, endTime: `2027-01-01T${endTime}Z` } } });
  readings.addExercise([
    workout("copy", "05:03:00", "06:00:00"), workout("run", "05:00:00", "06:00:00"),
    workout("warm-up", "04:59:00", "05:00:00"), workout("strength", "06:00:00", "06:30:00"),
  ]);
  readings.finish();
  assert.deepEqual([...readings.activities.keys()].sort(), ["run", "strength", "warm-up"]);
});

test("resting heart rate reads whole numbers sent as text", () => {
  const readings = new HealthReadings();
  readings.addRestingHeartRate([{ dataSource: garmin, dailyRestingHeartRate: { beatsPerMinute: "52", date: { year: 2026, month: 12, day: 9 } } }]);
  assert.deepEqual([...readings.days], [["2026-12-09", { restingHeartRateBpm: 52 }]]);
});

test("workouts keep the units and the kinds the app shows", () => {
  const readings = new HealthReadings();
  const workout = (id: string, exerciseType: string, more = {}) => ({
    name: `users/1/dataTypes/exercise/dataPoints/${id}`, dataSource: garmin,
    exercise: { exerciseType, displayName: "Padel", interval: { startTime: "2027-01-01T05:00:00Z", endTime: "2027-01-01T06:00:00Z" }, ...more },
  });
  readings.addExercise([
    workout("a", "RUNNING", { activeDuration: "3000.5s", metricsSummary: { distanceMillimeters: 10_050_000, caloriesKcal: 612.4, averageHeartRateBeatsPerMinute: "148" } }),
    workout("b", "SWIMMING_POOL"), workout("c", "STRENGTH_TRAINING"), workout("d", "BIKING"), workout("e", "RUNNING_TREADMILL"), workout("f", "OTHER"),
  ]);
  const activities = [...readings.activities.values()];
  assert.deepEqual(activities[0], {
    garminActivityId: "google-health:a", activityType: "Running", startedAt: new Date("2027-01-01T05:00:00Z"),
    durationSeconds: 3001, distanceMeters: 10_050, calories: 612, averageHeartRateBpm: 148,
  });
  assert.equal(activities[1].durationSeconds, 3600);
  assert.equal(activities[1].distanceMeters, null);
  assert.deepEqual(activities.map(({ activityType }) => sportOf(activityType)), ["run", "swim", "strength", "ride", "run", "other"]);
  assert.equal(activities[5].activityType, "Padel");
});

test("only a copy of a listed workout is replaced", () => {
  const at = (time: string) => new Date(`2027-01-01T${time}Z`);
  const stored = [
    { id: "1", garminActivityId: "google-health:old", startedAt: at("05:00:30"), durationSeconds: 60 },
    { id: "2", garminActivityId: "google-health:gone", startedAt: at("09:00:00"), durationSeconds: 60 },
    { id: "3", garminActivityId: "google-health:new", startedAt: at("05:00:00"), durationSeconds: 3600 },
    { id: "4", garminActivityId: "google-health:copy", startedAt: at("05:10:00"), durationSeconds: 3000 },
  ];
  assert.deepEqual(replacedActivities(stored, [{ garminActivityId: "google-health:new", startedAt: at("05:00:00"), durationSeconds: 3600 } as HealthActivity]), ["1", "4"]);
  assert.deepEqual(replacedActivities(stored, []), [], "an empty answer removes nothing");
});
