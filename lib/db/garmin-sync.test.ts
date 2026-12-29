import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, beforeEach } from "node:test";
import { addDays, dateFromKey, dateToKey } from "../dates";
import { importGarminHistory, initialSyncState, runScheduledSync, syncRecentGarminData } from "../garmin/runner";
import { encryptGarminToken } from "../garmin/token-crypto";
import { getPrisma } from "../prisma";

// Needs a migrated PostgreSQL database in DATABASE_URL. Creates and removes its own accounts.
process.env.GARMIN_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const now = new Date("2026-12-24T03:00:00.000Z"); // 07:00 on December 24 in Dubai
const today = "2026-12-24";
const database = getPrisma();
const users: string[] = [];
let userId = "";

/** Stands in for Garmin: a reading for every day, with switchable failures. */
class FakeGarmin {
  exchanges = 0;
  requests = 0;
  ranges: string[] = [];
  validToken = "";
  keyRejected = false;
  fail: (source: string, start: string) => number | null = () => null;
  hrv: (date: string) => number = () => 55;
  /** Days before this have no data; Garmin reports them with zero steps. */
  since = "0000-01-01";
  steps = 5000;

  fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const authorization = new Headers(init?.headers).get("authorization");
    if (url.pathname.includes("personal-api-key/token")) {
      this.exchanges += 1;
      if (this.keyRejected || authorization !== "ApiKey the-key") return new Response(null, { status: 401 });
      this.validToken = jwt(this.exchanges);
      return new Response(this.validToken);
    }
    this.requests += 1;
    if (authorization !== `Bearer ${this.validToken}`) return new Response(null, { status: 401 });
    const path = url.pathname.split("/");
    const isHrv = url.pathname.includes("hrv-service");
    const start = isHrv ? path.at(-2)! : url.searchParams.get("startDate")!;
    const end = isHrv ? path.at(-1)! : url.searchParams.get("endDate")!;
    const source = isHrv ? "HRV" : url.pathname.includes("sleep") ? "sleep" : url.pathname.includes("activities") ? "activities" : "daily";
    const status = this.fail(source, start);
    if (status) return new Response(null, { status });
    const days: string[] = [];
    for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
    if (source === "daily") {
      this.ranges.push(`${start}..${end}`);
      return Response.json({ data: days.map((calendarDate) => ({ calendarDate, movement: { steps: { value: calendarDate < this.since ? 0 : this.steps } }, floors: 7 })) });
    }
    if (source === "sleep") return Response.json(days.filter((day) => day >= this.since).map((calendarDate) => ({ calendarDate, sleepTimeSeconds: 25_200 })));
    if (source === "HRV") return Response.json({ hrvSummaries: days.filter((day) => day >= this.since).map((calendarDate) => ({ calendarDate, lastNightAvg: this.hrv(calendarDate) })) });
    if (end < this.since) return Response.json([]);
    return Response.json([{
      activityId: Number(end.replaceAll("-", "")),
      activityType: { typeKey: "running" },
      startTimeGMT: `${end}T06:00:00Z`,
      startTimeLocal: `${end}T10:00:00`,
      duration: 1800,
    }]);
  }) as typeof fetch;
}

function jwt(id: number, expiresInSeconds = 86_400) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "none" })}.${part({ id, exp: Math.floor(Date.now() / 1000) + expiresInSeconds })}.c2ln`;
}

async function connect(garmin: FakeGarmin, expiresAt = new Date(Date.now() + 86_400_000)) {
  garmin.validToken = jwt(0);
  await database.garminConnection.create({
    data: {
      userId,
      accessTokenEncrypted: encryptGarminToken(garmin.validToken),
      accessTokenExpiresAt: expiresAt,
      apiKeyEncrypted: encryptGarminToken("the-key"),
      ...initialSyncState(today),
    },
  });
}

const options = (garmin: FakeGarmin) => ({ now, fetcher: garmin.fetcher, pauseMs: 0 });
const connection = () => database.garminConnection.findUniqueOrThrow({ where: { userId } });
const storedDays = () => database.dailyMetric.count({ where: { userId } });

beforeEach(async () => {
  userId = (await database.user.create({ data: { email: `sync-${randomUUID()}@example.test` } })).id;
  users.push(userId);
});

after(async () => {
  await database.user.deleteMany({ where: { id: { in: users } } });
  await database.$disconnect();
});

test("renews an expired token from the stored key", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin, new Date(Date.now() - 1000));
  const result = await syncRecentGarminData(database, userId, options(garmin));
  assert.equal(garmin.exchanges, 1);
  assert.equal(result.metricsProcessed, 8); // seven recent days plus the last day already covered
  const saved = await connection();
  assert.ok(saved.accessTokenExpiresAt!.getTime() > Date.now());
  assert.ok(saved.lastSyncAt);
  assert.equal(saved.syncLockedUntil, null);

  await syncRecentGarminData(database, userId, options(garmin));
  assert.equal(garmin.exchanges, 1, "a valid token is reused");
});

test("renews once when Garmin rejects a token early, and reports a rejected key", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  garmin.validToken = "revoked-elsewhere";
  await syncRecentGarminData(database, userId, options(garmin));
  assert.equal(garmin.exchanges, 1);

  garmin.validToken = "revoked-again";
  garmin.keyRejected = true;
  await assert.rejects(syncRecentGarminData(database, userId, options(garmin)), /no longer accepts your API key/);
  const saved = await connection();
  assert.match(saved.lastSyncError ?? "", /no longer accepts/);
  assert.equal(saved.syncLockedUntil, null);
});

test("an interrupted history import resumes without gaps or duplicates", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  await syncRecentGarminData(database, userId, options(garmin));

  let windows = 0;
  garmin.fail = (source) => {
    if (source === "daily") windows += 1;
    return windows > 3 ? 500 : null;
  };
  await assert.rejects(importGarminHistory(database, userId, options(garmin)));
  const partial = await storedDays();
  assert.ok(partial > 7 && partial < 365, `stored ${partial} days`);

  garmin.fail = () => null;
  const result = await importGarminHistory(database, userId, options(garmin));
  assert.equal(result.complete, true);
  const metrics = await database.dailyMetric.findMany({ where: { userId }, orderBy: { date: "asc" } });
  assert.equal(metrics.length, 365);
  assert.equal(dateToKey(metrics[0].date), addDays(today, -364));
  assert.ok(metrics.every((metric) => metric.steps === 5000 && metric.hrvMs === 55 && metric.sleepDurationMin === 420));
  assert.equal(await database.garminSyncGap.count({ where: { userId } }), 0);

  const before = garmin.requests;
  assert.equal((await importGarminHistory(database, userId, options(garmin))).complete, true);
  assert.equal(garmin.requests, before, "a finished import makes no requests");
});

test("a short time budget still makes progress each call", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  const first = await importGarminHistory(database, userId, { ...options(garmin), budgetMs: 0 });
  assert.equal(first.complete, false);
  assert.equal(first.nextEnd, addDays(today, -35));
  assert.equal(await storedDays(), 28);
});

test("catches up on every day missed during an absence", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  await database.garminConnection.update({
    where: { userId },
    data: { syncedThrough: dateFromKey(addDays(today, -60)) },
  });
  await syncRecentGarminData(database, userId, options(garmin));
  assert.equal(await storedDays(), 61);
  assert.equal(dateToKey((await connection()).syncedThrough!), today);
});

test("records a failed source as a gap and fills it on a later sync", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  garmin.fail = (source) => (source === "HRV" ? 500 : null);
  const partial = await importGarminHistory(database, userId, { ...options(garmin), budgetMs: 0 });
  assert.deepEqual(partial.warnings, ["HRV"]);
  assert.equal(await database.garminSyncGap.count({ where: { userId, source: "HRV" } }), 28);
  assert.equal(await database.dailyMetric.count({ where: { userId, steps: 5000 } }), 28);

  garmin.fail = () => null;
  await syncRecentGarminData(database, userId, options(garmin));
  assert.equal(await database.garminSyncGap.count({ where: { userId } }), 0);
  assert.equal(await database.dailyMetric.count({ where: { userId, hrvMs: 55 } }), 35);
});

test("a rate limit pauses the import without skipping the range", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  garmin.fail = (source) => (source === "sleep" ? 429 : null);
  await assert.rejects(importGarminHistory(database, userId, options(garmin)), /rate-limited/);
  assert.equal(dateToKey((await connection()).historyNextEnd!), addDays(today, -7));
  assert.equal(await database.garminSyncGap.count({ where: { userId } }), 0);
});

test("refuses overlapping runs and recovers from an abandoned lock", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  await database.garminConnection.update({ where: { userId }, data: { syncLockedUntil: new Date(Date.now() + 60_000) } });
  await assert.rejects(syncRecentGarminData(database, userId, options(garmin)), /already running/);
  assert.equal(garmin.requests, 0);
  await database.garminConnection.update({ where: { userId }, data: { syncLockedUntil: new Date(Date.now() - 1000) } });
  await syncRecentGarminData(database, userId, options(garmin));
});

test("each sync checks the new readings for alerts", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  await importGarminHistory(database, userId, options(garmin));
  const checked = async () => (await database.user.findUniqueOrThrow({ where: { id: userId } })).alertsCheckedThrough;
  assert.equal(dateToKey((await checked())!), today, "a finished import is checked");
  assert.equal(await database.anomalyAlert.count({ where: { userId } }), 0);

  garmin.hrv = (date) => (date > addDays(today, -7) ? 40 : 55);
  await syncRecentGarminData(database, userId, options(garmin));
  const [alert] = await database.anomalyAlert.findMany({ where: { userId } });
  assert.equal(alert?.type, "SUSTAINED_LOW_HRV");
});

test("a full import reaches the oldest data, stops after two empty years and keeps Garmin's rows", async () => {
  const garmin = new FakeGarmin();
  garmin.since = addDays(today, -1500);
  await connect(garmin);
  const first = await importGarminHistory(database, userId, { ...options(garmin), full: true, budgetMs: 0 });
  assert.equal(first.complete, false);
  const result = await importGarminHistory(database, userId, options(garmin));
  assert.equal(result.complete, true);
  const oldest = await database.dailyMetric.findFirst({ where: { userId }, orderBy: { date: "asc" } });
  assert.equal(dateToKey(oldest!.date), garmin.since);
  assert.equal(await storedDays(), 1500 - 6, "empty days before the first reading are not stored");
  const reached = garmin.ranges.map((range) => range.slice(0, 10)).sort()[0];
  assert.ok(reached < addDays(garmin.since, -730) && reached > addDays(garmin.since, -790), reached);
  assert.equal(await database.garminRecord.count({ where: { userId, source: "sleep" } }), 1500 - 6);
  const raw = await database.garminRecord.findFirstOrThrow({ where: { userId, source: "daily summaries" } });
  assert.equal((raw.payload as { floors?: number }).floors, 7);
});

test("a full import ends where Garmin refuses older dates, without gaps or an error", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  const limit = addDays(today, -800);
  garmin.fail = (_source, start) => (start < limit ? 400 : null);
  assert.equal((await importGarminHistory(database, userId, { ...options(garmin), full: true })).complete, true);
  assert.ok(await storedDays() > 750);
  assert.equal(await database.garminSyncGap.count({ where: { userId } }), 0);
  assert.equal((await connection()).lastSyncError, null);
});

test("a refusal of recent dates is a failure, not the end of history", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  garmin.fail = () => 400;
  await assert.rejects(importGarminHistory(database, userId, { ...options(garmin), full: true }), /HTTP 400/);
  assert.ok((await connection()).historyNextEnd);
});

test("importing again after Garmin removed data keeps what is stored", async () => {
  const garmin = new FakeGarmin();
  garmin.since = addDays(today, -400);
  await connect(garmin);
  await importGarminHistory(database, userId, { ...options(garmin), full: true });
  const before = await database.dailyMetric.findMany({ where: { userId }, orderBy: { date: "asc" } });
  const records = await database.garminRecord.findMany({ where: { userId }, orderBy: { id: "asc" } });

  garmin.since = today;
  assert.equal((await importGarminHistory(database, userId, { ...options(garmin), full: true })).complete, true);
  assert.deepEqual(await database.dailyMetric.findMany({ where: { userId }, orderBy: { date: "asc" } }), before);
  assert.deepEqual(await database.garminRecord.findMany({ where: { userId }, orderBy: { id: "asc" } }), records);
});

test("a range is saved in short transactions", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  const sizes: number[] = [];
  const counted = new Proxy(database, {
    get(target, key) {
      if (key !== "$transaction") return Reflect.get(target, key);
      return (writes: Parameters<typeof target.$transaction>[0]) => {
        sizes.push((writes as unknown as unknown[]).length);
        return target.$transaction(writes);
      };
    },
  });
  await importGarminHistory(counted, userId, { ...options(garmin), budgetMs: 0 });
  assert.equal(await storedDays(), 28);
  assert.ok(sizes.length > 1 && Math.max(...sizes) <= 10, sizes.join(", "));
});

test("an empty reply counts as no data rather than a gap", async () => {
  const garmin = new FakeGarmin();
  await connect(garmin);
  garmin.fail = (source) => (source === "HRV" ? 204 : null);
  const result = await syncRecentGarminData(database, userId, options(garmin));
  assert.deepEqual(result.warnings, []);
  assert.equal(await database.garminSyncGap.count({ where: { userId } }), 0);
  assert.equal(await storedDays(), 8);
});

test("the scheduled run syncs recent days and finishes history unattended", async () => {
  // Limits this run to the test's own account on a shared database.
  const others = await database.garminConnection.count({ where: { userId: { notIn: users }, apiKeyEncrypted: { not: null } } });
  assert.equal(others, 0, "run this test against a database without connected accounts");
  await database.garminConnection.deleteMany({ where: { userId: { in: users } } });
  const garmin = new FakeGarmin();
  await connect(garmin);
  const summary = await runScheduledSync(database, options(garmin));
  assert.deepEqual(summary, { accounts: 1, synced: 1, failed: 0, skipped: 0 });
  assert.equal(await storedDays(), 365);
});
