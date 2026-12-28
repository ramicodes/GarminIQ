import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchGarminSyncResponses,
  GarminSyncError,
  mapGarminSyncResponses,
} from "./sync";

const startDate = "2026-11-10";
const endDate = "2026-11-16";

test("maps documented Garmin health and activity fields without filling missing values", () => {
  const mapped = mapGarminSyncResponses(
    {
      data: [
        {
          calendarDate: "2026-11-14",
          movement: { steps: { value: 6821 } },
          calories: { burnedActive: 438 },
          heartRate: { restingValue: 51 },
          stress: { avgLevel: 29 },
          bodyBattery: { latestValue: 74 },
          pulseOx: { avgValue: 97 },
        },
        {
          calendarDate: "2026-11-15",
          movement: {},
          heartRate: {},
          calories: {},
        },
      ],
    },
    [{
      calendarDate: "2026-11-14",
      sleepTimeSeconds: 25200,
      sleepScores: { overall: { value: 83 } },
      averageSpO2Value: 96,
    }],
    { hrvSummaries: [{ calendarDate: "2026-11-14", lastNightAvg: 62 }] },
    [{
      activityId: 123456,
      activityType: { typeKey: "trail_running" },
      startTimeGMT: "2026-11-14T10:00:00.000Z",
      startTimeLocal: "2026-11-14T06:00:00",
      duration: 3600,
      calories: 438.4,
      averageHR: 142.2,
      maxHR: 170,
      aerobicTrainingEffect: 3.2,
    }],
    startDate,
    endDate,
  );

  assert.deepEqual(mapped.metrics, [{
    date: "2026-11-14",
    values: {
      steps: 6821,
      activeCalories: 438,
      restingHeartRateBpm: 51,
      stressAvg: 29,
      bodyBattery: 74,
      spo2Avg: 97,
      sleepScore: 83,
      sleepDurationMin: 420,
      hrvMs: 62,
    },
  }]);
  assert.deepEqual(mapped.activities, [{
    garminActivityId: "123456",
    activityType: "Trail Running",
    startedAt: new Date("2026-11-14T10:00:00.000Z"),
    durationSeconds: 3600,
    distanceMeters: null,
    calories: 438,
    averageHeartRateBpm: 142,
    maxHeartRateBpm: 170,
    aerobicTrainingEffect: 3.2,
    elevationGainMeters: null,
  }]);
});

test("ignores out-of-window and empty health/activity records", () => {
  const mapped = mapGarminSyncResponses(
    { data: [{ calendarDate: "2026-11-09", movement: { steps: { value: 5000 } } }] },
    [],
    { hrvSummaries: [] },
    [{
      activityId: 1,
      activityType: { typeKey: "running" },
      startTimeGMT: "2026-11-17T10:00:00Z",
      startTimeLocal: "2026-11-17T06:00:00",
      duration: 1800,
    }],
    startDate,
    endDate,
  );

  assert.deepEqual(mapped, { metrics: [], activities: [] });
});

test("rejects malformed health response shapes rather than inventing readings", () => {
  assert.throws(
    () => mapGarminSyncResponses({ unexpected: [] }, [], { hrvSummaries: [] }, [], startDate, endDate),
    (error: unknown) => error instanceof GarminSyncError && /unexpected daily summaries/i.test(error.message),
  );
  assert.throws(
    () => mapGarminSyncResponses({ data: [] }, [], { hrvSummaries: {} }, [], startDate, endDate),
    (error: unknown) => error instanceof GarminSyncError && /unexpected HRV/i.test(error.message),
  );
});

test("requests only the documented bounded read endpoints with a bearer token", async () => {
  const requests: Array<{ url: string; authorization: string | null }> = [];
  const result = await fetchGarminSyncResponses("private-token", startDate, endDate, async (input, init) => {
    requests.push({
      url: String(input),
      authorization: new Headers(init?.headers).get("authorization"),
    });
    const url = String(input);
    if (url.includes("/usersummary-service/")) return Response.json({ data: [] });
    if (url.includes("/sleep-service/")) return Response.json([]);
    if (url.includes("/hrv-service/")) return Response.json({ hrvSummaries: [] });
    return Response.json([]);
  });

  assert.equal(requests.length, 4);
  assert.ok(requests.every((request) => request.authorization === "Bearer private-token"));
  assert.ok(requests.some(({ url }) =>
    url.includes("/usersummary-service/v2/dailysummaries?startDate=2026-11-10&endDate=2026-11-16"),
  ));
  assert.ok(requests.some(({ url }) =>
    url.includes("/activitylist-service/activities/search/activities?start=0&limit=20&startDate=2026-11-10&endDate=2026-11-16"),
  ));
  assert.deepEqual(result.warnings, []);
});

test("does not expose provider response bodies on authorization errors", async () => {
  await assert.rejects(
    fetchGarminSyncResponses("private-token", startDate, endDate, async () =>
      Response.json({ message: "private provider detail" }, { status: 401 }),
    ),
    (error: unknown) =>
      error instanceof GarminSyncError &&
      error.status === 409 &&
      !error.message.includes("private provider detail") &&
      /reconnect/i.test(error.message),
  );
});

test("keeps an early-morning run and reads offset-free GMT times as UTC", () => {
  const run = (startTimeGMT: string, startTimeLocal?: string) => mapGarminSyncResponses(
    { data: [] },
    [],
    { hrvSummaries: [] },
    [{ activityId: 7, activityType: { typeKey: "running" }, startTimeGMT, startTimeLocal, duration: 1800 }],
    "2026-12-20",
    "2026-12-26",
    "Asia/Dubai",
  ).activities;

  for (const activities of [
    run("2026-12-25 21:00:00", "2026-12-26 01:00:00"),
    run("2026-12-25T21:00:00.000Z"),
  ]) {
    assert.equal(activities.length, 1);
    assert.equal(activities[0].startedAt.toISOString(), "2026-12-25T21:00:00.000Z");
  }
  assert.deepEqual(run("2026-12-26T21:00:00Z"), []); // 01:00 on December 27 in Dubai
});

test("collects every page of activities", async () => {
  const offsets: string[] = [];
  const result = await fetchGarminSyncResponses("private-token", startDate, endDate, async (input) => {
    const url = new URL(String(input));
    if (url.pathname.includes("activitylist-service")) {
      const offset = url.searchParams.get("start") ?? "";
      offsets.push(offset);
      return Response.json(Array.from({ length: offset === "40" ? 3 : 20 }, (_, index) => ({ activityId: Number(offset) + index })));
    }
    if (url.pathname.includes("sleep-service")) return Response.json([]);
    return Response.json(url.pathname.includes("hrv-service") ? { hrvSummaries: [] } : { data: [] });
  });
  assert.deepEqual(offsets, ["0", "20", "40"]);
  assert.equal((result.activities as unknown[]).length, 43);
});
