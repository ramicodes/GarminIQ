import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, beforeEach } from "node:test";
import { addDays, dateFromKey, dateToKey } from "../dates";
import { importGarminHistory, initialSyncState, syncRecentGarminData } from "../garmin/runner";
import { encryptGarminToken } from "../garmin/token-crypto";
import { getPrisma } from "../prisma";
import { applyRetention, changeRetention, runScheduledRetention } from "../retention";
import { deleteAccount, deleteImportedData, exportUserData } from "../user-data";

// Needs a migrated PostgreSQL database in DATABASE_URL. Creates and removes its own accounts.
process.env.GARMIN_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const now = new Date("2026-12-24T03:00:00.000Z"); // 07:00 on December 24 in Dubai
const today = "2026-12-24";
const DAYS = 700;
const database = getPrisma();
const users: string[] = [];
let userId = "";
let otherId = "";

async function addAccount() {
  const { id } = await database.user.create({
    data: { email: `data-${randomUUID()}@example.test`, name: "Test Person", passwordHash: "secret-hash", weightKg: 70 },
  });
  users.push(id);
  const days = Array.from({ length: DAYS }, (_, index) => addDays(today, -index));
  await database.dailyMetric.createMany({ data: days.map((day) => ({ userId: id, date: dateFromKey(day), steps: 5000 })) });
  await database.garminRecord.createMany({
    data: days.flatMap((day) => ["daily summaries", "sleep"].map((source) => ({ userId: id, source, recordKey: day, payload: { calendarDate: day } }))),
  });
  // One activity a week, at 01:00 in Dubai, which is still the previous day in UTC.
  const weeks = days.filter((_, index) => index % 7 === 0);
  const activityId = (day: string) => day.replaceAll("-", "");
  await database.activity.createMany({
    data: weeks.map((day) => ({
      userId: id, garminActivityId: activityId(day), activityType: "running", startedAt: new Date(`${day}T01:00:00+04:00`), durationSeconds: 1800,
    })),
  });
  await database.garminRecord.createMany({
    data: [
      ...weeks.map((day) => ({ userId: id, source: "activities", recordKey: activityId(day), payload: { startTimeLocal: `${day}T01:00:00` } })),
      { userId: id, source: "activities", recordKey: "1", payload: { startTimeLocal: "2020-01-01T10:00:00" } },
      { userId: id, source: "activities", recordKey: "2", payload: { startTimeLocal: `${today}T10:00:00` } },
      { userId: id, source: "activities", recordKey: "3", payload: {} },
    ],
  });
  for (const day of [today, addDays(today, -400)]) {
    await database.anomalyAlert.create({
      data: { userId: id, date: dateFromKey(day), type: "SUSTAINED_LOW_HRV", severity: "LOW", title: "t", detail: "d" },
    });
    await database.garminSyncGap.create({ data: { userId: id, date: dateFromKey(day), source: "HRV" } });
  }
  await database.garminConnection.create({
    data: {
      userId: id,
      accessTokenEncrypted: encryptGarminToken("the-token"),
      apiKeyEncrypted: encryptGarminToken("the-key"),
      ...initialSyncState(today),
      historyStart: dateFromKey("2005-01-01"),
      historyNextEnd: null,
    },
  });
  return id;
}

async function counts(id: string) {
  const where = { userId: id };
  return {
    metrics: await database.dailyMetric.count({ where }),
    activities: await database.activity.count({ where }),
    records: await database.garminRecord.count({ where }),
    alerts: await database.anomalyAlert.count({ where }),
    gaps: await database.garminSyncGap.count({ where }),
    connections: await database.garminConnection.count({ where }),
  };
}
const full = { metrics: DAYS, activities: 100, records: DAYS * 2 + 103, alerts: 2, gaps: 2, connections: 1 };
const nothing = { metrics: 0, activities: 0, records: 0, alerts: 0, gaps: 0, connections: 0 };

/** Answers every request with readings for each requested day. */
function garmin(beforeReply: () => Promise<void> = async () => {}) {
  const starts: string[] = [];
  const fetcher = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const path = url.pathname.split("/");
    if (url.pathname.includes("hrv-service")) return Response.json({ hrvSummaries: [] });
    if (url.pathname.includes("sleep") || url.pathname.includes("activities")) return Response.json([]);
    const start = url.searchParams.get("startDate") ?? path.at(-2)!;
    const end = url.searchParams.get("endDate") ?? path.at(-1)!;
    starts.push(start);
    await beforeReply();
    const data = [];
    for (let day = start; day <= end; day = addDays(day, 1)) data.push({ calendarDate: day, movement: { steps: { value: 1 } } });
    return Response.json({ data });
  }) as typeof fetch;
  return { starts, options: { now, fetcher, pauseMs: 0 } };
}

beforeEach(async () => {
  userId = await addAccount();
  otherId = await addAccount();
});

after(async () => {
  await database.user.deleteMany({ where: { id: { in: users } } });
  await database.$disconnect();
});

test("without a limit nothing is ever deleted", async () => {
  assert.equal((await database.user.findUniqueOrThrow({ where: { id: userId } })).retentionDays, null, "the default is no limit");
  await runScheduledRetention(database, now);
  await applyRetention(database, userId, now);
  assert.deepEqual(await counts(userId), full);
});

test("a limit that would delete data waits for confirmation, then applies only to its own account", async () => {
  const asked = await changeRetention(database, userId, 90, false, now);
  assert.deepEqual(asked, { saved: false, cutoff: "2026-09-26", wouldDelete: { days: DAYS - 90, activities: 87 } });
  assert.deepEqual(await counts(userId), full);
  assert.equal((await database.user.findUniqueOrThrow({ where: { id: userId } })).retentionDays, null);

  const saved = await changeRetention(database, userId, 90, true, now);
  assert.deepEqual(saved, { saved: true, deleted: { days: DAYS - 90, activities: 87 } });
  // Garmin's rows: two a day, one per activity, one recent row and one undated row the app could not read.
  assert.deepEqual(await counts(userId), { metrics: 90, activities: 13, records: 180 + 13 + 2, alerts: 1, gaps: 1, connections: 1 });
  const oldest = await database.dailyMetric.findFirstOrThrow({ where: { userId }, orderBy: { date: "asc" } });
  assert.equal(dateToKey(oldest.date), "2026-09-26");
  assert.deepEqual(await counts(otherId), full);
  const connection = await database.garminConnection.findUniqueOrThrow({ where: { userId } });
  assert.equal(dateToKey(connection.historyStart!), "2026-09-26", "the full history no longer counts as imported");
});

test("the daily run removes what has aged past the limit, and lifting the limit stops it", async () => {
  await changeRetention(database, userId, 365, true, now);
  const later = new Date(now.getTime() + 10 * 86_400_000);
  assert.equal((await runScheduledRetention(database, later)).failed, 0);
  assert.equal((await counts(userId)).metrics, 355);
  assert.deepEqual(await changeRetention(database, userId, null, false, later), { saved: true, deleted: { days: 0, activities: 0 } });
  await runScheduledRetention(database, new Date(now.getTime() + 300 * 86_400_000));
  assert.equal((await counts(userId)).metrics, 355);
});

test("syncs and imports fetch nothing older than the limit", async () => {
  await changeRetention(database, userId, 90, true, now);
  await database.garminConnection.update({ where: { userId }, data: { syncedThrough: dateFromKey(addDays(today, -300)) } });
  const { starts, options } = garmin();
  await syncRecentGarminData(database, userId, options);
  assert.equal((await importGarminHistory(database, userId, { ...options, full: true })).complete, true);
  assert.equal([...starts].sort()[0], "2026-09-26");
  assert.equal((await counts(userId)).metrics, 90);

  // An import that was already pending below the limit simply ends.
  await database.garminConnection.update({
    where: { userId },
    data: { historyStart: dateFromKey("2005-01-01"), historyNextEnd: dateFromKey("2020-01-01") },
  });
  assert.equal((await importGarminHistory(database, userId, options)).complete, true);
  assert.equal((await counts(userId)).metrics, 90);
});

test("the download holds everything stored, without secrets or other people's data", async () => {
  const parts = await exportUserData(database, userId, now);
  let text = "";
  for await (const part of parts!) text += part;
  const data = JSON.parse(text);
  assert.equal(data.account.name, "Test Person");
  assert.equal(data.account.weightKg, 70);
  assert.equal(data.dailyMetrics.length, full.metrics);
  assert.equal(new Set(data.dailyMetrics.map((row: { date: string }) => row.date)).size, full.metrics);
  assert.equal(data.activities.length, full.activities);
  assert.equal(data.originalGarminRecords.length, full.records);
  assert.equal(new Set(data.originalGarminRecords.map((row: { source: string; recordKey: string }) => row.source + row.recordKey)).size, full.records);
  assert.equal(data.alerts.length, 2);
  assert.equal(data.failedGarminRequests.length, 2);
  const { accessTokenEncrypted, apiKeyEncrypted } = await database.garminConnection.findUniqueOrThrow({ where: { userId } });
  for (const secret of ["secret-hash", accessTokenEncrypted, apiKeyEncrypted!, otherId]) assert.ok(!text.includes(secret));
  assert.equal(await exportUserData(database, "missing"), null);
});

test("deleting imported data keeps the account and nobody else's data is touched", async () => {
  await deleteImportedData(database, userId);
  assert.deepEqual(await counts(userId), nothing);
  assert.equal((await database.user.findUniqueOrThrow({ where: { id: userId } })).weightKg, 70);
  assert.deepEqual(await counts(otherId), full);
});

test("deleting the account removes every row that belongs to it", async () => {
  await deleteAccount(database, userId);
  assert.deepEqual(await counts(userId), nothing);
  assert.equal(await database.user.count({ where: { id: userId } }), 0);
  assert.deepEqual(await counts(otherId), full);
});

test("data deleted while an import is running does not come back", async () => {
  await database.garminConnection.update({ where: { userId }, data: { historyNextEnd: dateFromKey(addDays(today, -7)) } });
  let requests = 0;
  const { options } = garmin(async () => {
    requests += 1;
    if (requests === 2) await deleteImportedData(database, userId);
  });
  await assert.rejects(importGarminHistory(database, userId, options), /disconnected during the sync/);
  assert.deepEqual(await counts(userId), nothing);
});

test("data deleted while a range is being saved does not come back", async () => {
  await database.garminConnection.update({ where: { userId }, data: { historyNextEnd: dateFromKey(addDays(today, -7)) } });
  let saves = 0;
  const interrupted = new Proxy(database, {
    get(target, key) {
      if (key !== "$transaction") return Reflect.get(target, key);
      return async (writes: Parameters<typeof target.$transaction>[0]) => {
        saves += 1;
        if (saves === 2) await deleteImportedData(database, userId);
        return target.$transaction(writes);
      };
    },
  });
  await assert.rejects(importGarminHistory(interrupted, userId, garmin().options), /disconnected during the sync/);
  assert.equal(saves, 2);
  assert.deepEqual(await counts(userId), nothing);
});
