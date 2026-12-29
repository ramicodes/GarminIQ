import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, beforeEach } from "node:test";
import { acknowledgeAlert, refreshAlerts } from "../alert-store";
import { addDays, dateFromKey, dateToKey } from "../dates";
import { getPrisma } from "../prisma";
import { ordinaryDays } from "../test-days";

// Needs a migrated PostgreSQL database in DATABASE_URL. Creates and removes its own accounts.
const now = new Date("2026-12-24T03:00:00.000Z"); // 07:00 on December 24 in Dubai
const today = "2026-12-24";
const database = getPrisma();
const users: string[] = [];
let userId = "";

const newUser = async () => {
  const { id } = await database.user.create({ data: { email: `alerts-${randomUUID()}@example.test` } });
  users.push(id);
  return id;
};
const setDay = (date: string, data: { hrvMs?: number; sleepScore?: number; restingHeartRateBpm?: number }) =>
  database.dailyMetric.update({ where: { userId_date: { userId, date: dateFromKey(date) } }, data });
const alerts = () => database.anomalyAlert.findMany({ where: { userId }, orderBy: { date: "asc" } });
const poorNight = { hrvMs: 22, sleepScore: 31, restingHeartRateBpm: 82 };

beforeEach(async () => {
  userId = await newUser();
  await database.dailyMetric.createMany({
    data: ordinaryDays(90).map(({ date }) => ({
      userId, date: dateFromKey(date), hrvMs: 60, restingHeartRateBpm: 50, sleepScore: 80, sleepDurationMin: 430,
    })),
  });
});

after(async () => {
  await database.user.deleteMany({ where: { id: { in: users } } });
  await database.$disconnect();
});

test("records the check even when nothing is unusual", async () => {
  await refreshAlerts(database, userId, now);
  assert.deepEqual(await alerts(), []);
  const user = await database.user.findUniqueOrThrow({ where: { id: userId } });
  assert.equal(dateToKey(user.alertsCheckedThrough!), today);
});

test("a poor night is stored once and stays acknowledged", async () => {
  await setDay(today, poorNight);
  await refreshAlerts(database, userId, now);
  await refreshAlerts(database, userId, now);
  const [alert, ...others] = await alerts();
  assert.equal(others.length, 0);
  assert.equal(alert.status, "OPEN");
  assert.equal(alert.severity, "HIGH");

  assert.equal(await acknowledgeAlert(database, await newUser(), alert.id), false, "another account cannot change it");
  assert.equal(await acknowledgeAlert(database, userId, alert.id), true);
  assert.equal(await acknowledgeAlert(database, userId, alert.id), false);
  await refreshAlerts(database, userId, now);
  assert.equal((await alerts())[0].status, "ACKNOWLEDGED");
});

test("an open alert is resolved when Garmin corrects the reading or the week passes", async () => {
  await setDay(today, poorNight);
  await refreshAlerts(database, userId, now);
  await setDay(today, { hrvMs: 60, sleepScore: 80, restingHeartRateBpm: 50 });
  await refreshAlerts(database, userId, now);
  assert.equal((await alerts())[0].status, "RESOLVED");

  await setDay(today, poorNight);
  await refreshAlerts(database, userId, now);
  assert.equal((await alerts())[0].status, "OPEN", "a returning finding reopens");
  await refreshAlerts(database, userId, new Date("2027-01-02T03:00:00.000Z"));
  assert.equal((await alerts())[0].status, "RESOLVED");
});

test("a sustained change keeps one alert when late readings move its first day", async () => {
  for (let age = 0; age < 8; age += 1) await setDay(addDays(today, -age), { hrvMs: 48 });
  await refreshAlerts(database, userId, now);
  const [first] = await alerts();
  assert.equal(first.type, "SUSTAINED_LOW_HRV");
  await acknowledgeAlert(database, userId, first.id);
  for (let age = 8; age < 11; age += 1) await setDay(addDays(today, -age), { hrvMs: 48 });
  await refreshAlerts(database, userId, now);
  const stored = await alerts();
  assert.equal(stored.length, 1);
  assert.equal(stored[0].status, "ACKNOWLEDGED");
});

test("leaves other kinds of alert alone", async () => {
  await database.anomalyAlert.create({
    data: { userId, date: dateFromKey(today), type: "OTHER", severity: "LOW", title: "Other", detail: "Other" },
  });
  await refreshAlerts(database, userId, now);
  assert.equal((await alerts())[0].status, "OPEN");
});
