import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before } from "node:test";
import { addDays, dateFromKey } from "../dates";
import { loadOverview } from "../overview";
import { getPrisma } from "../prisma";

// Needs a migrated PostgreSQL database in DATABASE_URL. Creates and removes its own accounts.
const now = new Date("2026-12-24T03:00:00.000Z"); // 07:00 on December 24 in Dubai
const today = "2026-12-24";
const zone = "Asia/Dubai";
const suffix = randomUUID();
let longUser = "";
let emptyUser = "";

before(async () => {
  const database = getPrisma();
  longUser = (await database.user.create({ data: { email: `long-${suffix}@example.test` } })).id;
  emptyUser = (await database.user.create({ data: { email: `empty-${suffix}@example.test` } })).id;
  await database.dailyMetric.createMany({
    data: Array.from({ length: 400 }, (_, age) => ({
      userId: longUser,
      date: dateFromKey(addDays(today, -age)),
      hrvMs: age === 0 ? 61 : 40,
      sleepScore: 80,
      steps: age < 7 ? 7000 : 1000,
    })),
  });
  await database.activity.create({
    data: {
      userId: longUser,
      garminActivityId: "1",
      activityType: "Running",
      startedAt: new Date("2026-12-23T22:00:00.000Z"), // 02:00 on December 24 in Dubai
      durationSeconds: 1800,
    },
  });
});

after(async () => {
  const database = getPrisma();
  await database.user.deleteMany({ where: { id: { in: [longUser, emptyUser] } } });
  await database.$disconnect();
});

test("a 400-day account shows today's record and the newest 90 days", async () => {
  const overview = await loadOverview(getPrisma(), longUser, zone, now);
  assert.equal(overview.latestDate, today);
  assert.equal(overview.todayMetric?.hrvMs, 61);
  assert.equal(overview.averageSteps, 7000);
  assert.equal(overview.series.length, 90);
  assert.equal(overview.series.at(-1)?.date, "Dec 24");
  assert.equal(overview.series.at(-1)?.hrvMs, 61);
  assert.notEqual(overview.readiness, null);
});

test("a 02:00 Dubai run counts toward its local day", async () => {
  const overview = await loadOverview(getPrisma(), longUser, zone, now);
  assert.equal(overview.series.at(-1)?.trainingMinutes, 30);
  assert.equal(overview.series.at(-2)?.trainingMinutes, 0);
});

test("yesterday's readings do not produce a score for today", async () => {
  const nextDay = new Date("2026-12-25T03:00:00.000Z");
  const overview = await loadOverview(getPrisma(), longUser, zone, nextDay);
  assert.equal(overview.latestDate, today);
  assert.equal(overview.readiness, null);
});

test("an empty account shows no score", async () => {
  const overview = await loadOverview(getPrisma(), emptyUser, zone, now);
  assert.equal(overview.latestDate, null);
  assert.equal(overview.readiness, null);
  assert.equal(overview.averageSteps, null);
  assert.equal(overview.series.some((point) => point.recorded), false);
});
