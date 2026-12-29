import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before } from "node:test";
import { addDays, dateFromKey } from "../dates";
import { loadGuideDays, loadWeeklySummary } from "../guide-data";
import { getPrisma } from "../prisma";

// Needs a migrated PostgreSQL database in DATABASE_URL. Creates and removes its own accounts.
const database = getPrisma();
const monday = "2026-12-14";
const sunday = "2026-12-20";
let userId = "";
let otherId = "";

before(async () => {
  userId = (await database.user.create({ data: { email: `guide-${randomUUID()}@example.test` } })).id;
  otherId = (await database.user.create({ data: { email: `guide-${randomUUID()}@example.test` } })).id;
  await database.dailyMetric.createMany({
    data: Array.from({ length: 80 }, (_, age) => ({
      userId, date: dateFromKey(addDays(sunday, 5 - age)), hrvMs: 60, restingHeartRateBpm: age <= 11 && age >= 5 ? 60 : 50, sleepDurationMin: 440, steps: 9000,
    })),
  });
  const activity = (owner: string, id: string, startedAt: string) => ({
    userId: owner, garminActivityId: id, activityType: "Running", startedAt: new Date(startedAt), durationSeconds: 3600,
  });
  await database.activity.createMany({
    data: [
      activity(userId, "in", "2026-12-13T21:00:00.000Z"), // 01:00 on Monday in Dubai
      activity(userId, "out", "2026-12-20T21:00:00.000Z"), // 01:00 on the next Monday in Dubai
      activity(otherId, "other", "2026-12-16T08:00:00.000Z"),
    ],
  });
  const alert = (owner: string, day: string) => ({
    userId: owner, date: dateFromKey(day), type: "SUSTAINED_HIGH_RESTING_HR", severity: "MEDIUM" as const, title: "Resting heart rate higher", detail: "Test",
  });
  await database.anomalyAlert.createMany({ data: [alert(userId, "2026-12-17"), alert(userId, "2026-12-01"), alert(otherId, "2026-12-17")] });
});

after(async () => {
  await database.user.deleteMany({ where: { id: { in: [userId, otherId] } } });
  await database.$disconnect();
});

test("loads consecutive days for one account and fills missing ones with nothing", async () => {
  const days = await loadGuideDays(database, userId, "2026-12-25");
  assert.equal(days.length, 394);
  assert.equal(days.at(-1)?.date, "2026-12-25");
  assert.equal(days.at(-1)?.steps, 9000);
  assert.equal(days[0].steps, null);
  assert.ok((await loadGuideDays(database, otherId, "2026-12-25")).every((day) => day.hrvMs === null));
});

test("summarizes one local week for one account", async () => {
  const { summary, alerts } = await loadWeeklySummary(database, userId, "Asia/Dubai", monday, 40);
  assert.equal(summary.start, monday);
  assert.equal(summary.end, sunday);
  assert.equal(summary.training.sessions, 1);
  assert.equal(summary.outlook, "one-below");
  assert.equal(alerts.length, 1);
});
