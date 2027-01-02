import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, beforeEach } from "node:test";
import { addDays, dateFromKey, dateToKey } from "../dates";
import { resolveGoogleSignIn } from "../google-sign-in";
import { connectHealth, lockSources, runScheduledHealthSync, saveHealthConnection, sourceConflict, syncGoogleHealth, usesGoogleHealth, withdrawalOf } from "../google-health/sync";
import { isOwner, listInvitations } from "../invitations";
import { getPrisma } from "../prisma";
import { deleteAccount, deleteImportedData, exportUserData } from "../user-data";

// Needs a migrated PostgreSQL database in DATABASE_URL. Creates and removes its own accounts.
process.env.GARMIN_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const now = new Date("2027-01-02T03:00:00.000Z"); // 07:00 on January 2 in Dubai
const today = "2027-01-02";
const database = getPrisma();
const users: string[] = [];
let userId = "";

/** Stands in for Google: a night, a resting heart rate and steps for every day, and a run every third day. */
class FakeGoogle {
  ended = false;
  /** Nothing before this day, as on a phone that is still uploading. */
  since = "2026-01-01";
  until = today;
  fail: (type: string, start: string) => number | null = () => null;
  runId = "run";
  packageName = "com.garmin.android.apps.connectmobile";
  reads: string[] = [];
  revoked: string[] = [];
  onRead = async () => {};

  fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const form = new URLSearchParams(init?.body as URLSearchParams);
    if (url.pathname === "/revoke") { this.revoked.push(form.get("token")!); return Response.json({}); }
    if (url.pathname === "/token") {
      assert.equal(form.get("grant_type"), "refresh_token");
      return this.ended ? Response.json({ error: "invalid_grant" }, { status: 400 }) : Response.json({ access_token: "access" });
    }
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access");
    const type = url.pathname.split("/").at(-2)!;
    const [, start, before] = /"(.+?)".+"(.+?)"/.exec(url.searchParams.get("filter")!)!;
    const status = this.fail(type, start);
    if (status) return Response.json({ error: {} }, { status });
    this.reads.push(`${type} ${start}`);
    await this.onRead();
    const dataSource = { application: { packageName: this.packageName } };
    const points: object[] = [];
    for (let day = start; day < before; day = addDays(day, 1)) {
      if (day < this.since || day > this.until) continue;
      const [year, month, date] = day.split("-").map(Number);
      const civil = { year, month, day: date };
      if (type === "sleep") points.push({ dataSource, sleep: { interval: { endTime: `${day}T02:00:00Z`, endUtcOffset: "14400s" }, summary: { minutesAsleep: "420" } } });
      if (type === "daily-resting-heart-rate") points.push({ dataSource, dailyRestingHeartRate: { date: civil, beatsPerMinute: "50" } });
      if (type === "steps") for (let part = 0; part < 2; part += 1) points.push({ dataSource, steps: { count: "2000", interval: { startTime: `${day}T0${5 + part}:00:00Z`, endTime: `${day}T0${6 + part}:00:00Z`, civilStartTime: { date: civil } } } });
      if (type === "exercise" && date % 3 === 0) points.push({ name: `x/${this.runId}-${day}`, dataSource, exercise: { exerciseType: "RUNNING", interval: { startTime: `${day}T03:00:00Z`, endTime: `${day}T03:40:00Z` } } });
    }
    const size = Math.min(Number(url.searchParams.get("pageSize")), 25);
    const offset = Number(url.searchParams.get("pageToken") ?? 0);
    return Response.json({ dataPoints: points.slice(offset, offset + size), nextPageToken: offset + size < points.length ? String(offset + size) : "" });
  }) as typeof fetch;
}

const credentials = { clientId: "id", clientSecret: "secret" };
const options = (google: FakeGoogle, more = {}) => ({ now, credentials, fetcher: google.fetcher, ...more });
const connection = () => database.googleHealthConnection.findUniqueOrThrow({ where: { userId } });
const count = () => Promise.all([database.dailyMetric.count({ where: { userId } }), database.activity.count({ where: { userId } })]);

beforeEach(async () => {
  userId = (await database.user.create({ data: { email: `health-${randomUUID()}@example.test` } })).id;
  users.push(userId);
  await saveHealthConnection(database, userId, "refresh", today);
});

after(async () => {
  await database.user.deleteMany({ where: { id: { in: users } } });
  await database.$disconnect();
});

test("the first sync brings in the past year, and a second one changes nothing", async () => {
  const google = new FakeGoogle();
  const result = await syncGoogleHealth(database, userId, options(google));
  assert.equal(result.complete, true);
  const first = await count();
  assert.equal(first[0], 366);
  const day = await database.dailyMetric.findUniqueOrThrow({ where: { userId_date: { userId, date: dateFromKey("2026-08-15") } } });
  assert.deepEqual([day.sleepDurationMin, day.restingHeartRateBpm, day.steps, day.hrvMs], [420, 50, 4000, null]);
  const saved = await connection();
  assert.equal(saved.historyNextEnd, null);
  assert.equal(dateToKey(saved.syncedThrough!), today);
  assert.equal(saved.syncLockedUntil, null);
  assert.ok(!saved.refreshTokenEncrypted.includes("refresh"));

  google.reads = [];
  await syncGoogleHealth(database, userId, options(google));
  assert.deepEqual(await count(), first);
  assert.deepEqual([...new Set(google.reads.map((read) => read.split(" ")[1]))], ["2026-12-27"]);
});

test("nothing is lost while the phone has not uploaded", async () => {
  const google = new FakeGoogle();
  google.until = "2025-01-01";
  const empty = await syncGoogleHealth(database, userId, options(google));
  assert.deepEqual([empty.metricsProcessed, empty.complete], [0, true]);
  assert.ok((await connection()).historyNextEnd, "the year is looked at again");

  google.until = "2026-12-10"; // then silent for weeks
  await syncGoogleHealth(database, userId, options(google));
  google.until = "2027-01-20";
  google.reads = [];
  await syncGoogleHealth(database, userId, options(google, { now: new Date("2027-01-20T03:00:00Z") }));
  assert.equal(await database.dailyMetric.count({ where: { userId, date: { gte: dateFromKey("2026-12-01") } } }), 51);
});

test("a full import can be asked for again", async () => {
  const google = new FakeGoogle();
  google.since = "2026-12-20";
  await syncGoogleHealth(database, userId, options(google));
  google.since = "2026-01-01";
  await syncGoogleHealth(database, userId, options(google));
  assert.equal((await count())[0], 14);
  await syncGoogleHealth(database, userId, options(google, { again: true }));
  assert.equal((await count())[0], 366);
});

test("an interrupted import keeps its progress and recent days", async () => {
  const google = new FakeGoogle();
  google.fail = (type, start) => (type === "steps" && start < "2026-11-01" ? 503 : null);
  const result = await syncGoogleHealth(database, userId, options(google));
  assert.equal(result.complete, false);
  const saved = await connection();
  assert.equal(saved.lastSyncError, null);
  assert.ok(saved.historyNextEnd);
  google.fail = () => null;
  assert.equal((await syncGoogleHealth(database, userId, options(google))).complete, true);
  assert.equal((await count())[0], 366);

  const capped = await syncGoogleHealth(database, userId, options(google, { again: true, budgetMs: 0 }));
  assert.equal(capped.complete, false);
});

test("a workout that comes back under a new id is stored once", async () => {
  const google = new FakeGoogle();
  await syncGoogleHealth(database, userId, options(google));
  const before = await count();
  google.runId = "edited";
  await syncGoogleHealth(database, userId, options(google));
  assert.deepEqual(await count(), before);
});

test("readings of other apps are left out, and the person is told why", async () => {
  const google = new FakeGoogle();
  google.packageName = "com.google.android.apps.fitness";
  const result = await syncGoogleHealth(database, userId, options(google));
  assert.equal(result.onlyOtherApps, true);
  assert.deepEqual(await count(), [0, 0]);
});

test("ended access is explained, and one account's failure does not stop the others", async () => {
  const google = new FakeGoogle();
  google.ended = true;
  await assert.rejects(syncGoogleHealth(database, userId, options(google)), { status: 409, message: /Connect it again/ });
  assert.match((await connection()).lastSyncError!, /Connect it again/);
  const summary = await runScheduledHealthSync(database, options(google));
  assert.equal(summary.failed, summary.accounts);
  await saveHealthConnection(database, userId, "new", today);
  assert.equal((await connection()).lastSyncError, null);
  assert.deepEqual(await runScheduledHealthSync(database, { credentials: null }), { accounts: 0, synced: 0, failed: 0, skipped: 0 });
});

test("two syncs at once: the second is refused", async () => {
  const google = new FakeGoogle();
  const results = await Promise.allSettled([1, 2].map(() => syncGoogleHealth(database, userId, options(google))));
  assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
});

test("the time limit the person chose is respected", async () => {
  await database.user.update({ where: { id: userId }, data: { retentionDays: 90 } });
  await syncGoogleHealth(database, userId, options(new FakeGoogle()));
  assert.equal((await count())[0], 90);
});

test("deleting during an import leaves nothing behind, and access is withdrawn", async () => {
  const google = new FakeGoogle();
  let reads = 0;
  google.onRead = async () => { if ((reads += 1) === 12) await deleteImportedData(database, userId); };
  const withdraw = await withdrawalOf(database, userId, google.fetcher);
  await assert.rejects(syncGoogleHealth(database, userId, options(google)), { status: 409 });
  await withdraw();
  assert.deepEqual(google.revoked, ["refresh"]);
  assert.deepEqual(await count(), [0, 0]);
});

test("an account uses one source", async () => {
  await syncGoogleHealth(database, userId, options(new FakeGoogle(), { budgetMs: 0 }));
  assert.equal(await usesGoogleHealth(database, userId), true);
  assert.equal(await sourceConflict(database, userId), null, "connecting again is fine");
  const other = (await database.user.create({ data: { email: `health-${randomUUID()}@example.test` } })).id;
  users.push(other);
  await database.activity.create({ data: { userId: other, garminActivityId: "123", activityType: "Running", startedAt: now, durationSeconds: 60 } });
  assert.equal(await sourceConflict(database, other), "garmin-data");
  assert.equal(await usesGoogleHealth(database, other), false);
});

test("connecting both sources at the same moment leaves one", async () => {
  await database.googleHealthConnection.deleteMany({ where: { userId } });
  let health: Promise<boolean> | undefined;
  await database.$transaction(async (transaction) => {
    await lockSources(transaction, userId);
    health = connectHealth(database, userId, "refresh", today);
    await new Promise((resolve) => setTimeout(resolve, 300));
    await transaction.garminConnection.create({ data: { userId, accessTokenEncrypted: "x" } });
  });
  assert.equal(await health, false);
  assert.equal(await database.googleHealthConnection.count({ where: { userId } }), 0);
});

test("the download names the connection without its key", async () => {
  let file = "";
  for await (const part of (await exportUserData(database, userId))!) file += part;
  const parsed = JSON.parse(file) as { googleHealthConnection: object };
  assert.ok(parsed.googleHealthConnection);
  assert.doesNotMatch(file, /refreshToken/);
});

test("an invitation opens one account for a confirmed Google email while sign-ups are closed", async () => {
  const email = `invited-${randomUUID()}@example.test`;
  const closed = { linkUserId: null, registrationOpen: false };
  const person = { googleId: randomUUID(), email: email.toUpperCase(), emailVerified: true, name: "Guest" };
  assert.deepEqual(await resolveGoogleSignIn(database, person, closed), { ok: false, reason: "closed" });
  await database.invitation.create({ data: { email } });
  assert.deepEqual(await resolveGoogleSignIn(database, { ...person, emailVerified: false }, closed), { ok: false, reason: "closed" });
  const joined = await resolveGoogleSignIn(database, person, closed);
  assert.ok(joined.ok);
  users.push(joined.userId);
  assert.equal((await listInvitations(database)).find((item) => item.email === email)?.joined, true);
  assert.equal(await isOwner(database, joined.userId), false);
  await deleteAccount(database, joined.userId);
  assert.deepEqual(await resolveGoogleSignIn(database, person, closed), { ok: false, reason: "closed" });
});
