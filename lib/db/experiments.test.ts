import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, beforeEach } from "node:test";
import { addDays } from "../dates";
import { createExperiment, deleteExperiment, loadExperiments, saveCheckIn, stopExperiment } from "../experiment-data";
import type { NewExperiment } from "../experiments";
import { getPrisma } from "../prisma";
import { deleteAccount, deleteImportedData, exportUserData } from "../user-data";

// Needs a migrated PostgreSQL database in DATABASE_URL. Creates and removes its own accounts.
const today = "2026-12-24";
const database = getPrisma();
const users: string[] = [];
let userId = "";
let otherId = "";
const value: NewExperiment = { change: "No caffeine after 2 PM", measure: "sleepDurationMin", hoped: "up", days: 28, startDate: addDays(today, -5) };

const addAccount = async () => {
  const { id } = await database.user.create({ data: { email: `experiments-${randomUUID()}@example.test` } });
  users.push(id);
  return id;
};
beforeEach(async () => { [userId, otherId] = [await addAccount(), await addAccount()]; });
after(async () => {
  await database.user.deleteMany({ where: { id: { in: users } } });
  await database.$disconnect();
});

test("only one experiment runs at a time, even when two start together", async () => {
  const started = await Promise.all([createExperiment(database, userId, value, today), createExperiment(database, userId, value, today)]);
  assert.equal(started.filter(Boolean).length, 1);
  assert.ok(await createExperiment(database, otherId, value, today), "other people are not affected");
  assert.ok(await createExperiment(database, userId, { ...value, startDate: addDays(today, -100) }, today), "looking back is always possible");
  assert.deepEqual((await loadExperiments(database, userId, today)).map(({ status }) => status), ["running", "answered"]);
});

test("check-ins are kept once a day, within the experiment and for its owner only", async () => {
  const id = (await createExperiment(database, userId, value, today))!;
  assert.equal(await saveCheckIn(database, userId, id, { date: today, kept: true, notes: ["Ill", "<script>"] }, today), true);
  assert.equal(await saveCheckIn(database, userId, id, { date: today, kept: false, notes: ["Travelling"] }, today), true);
  assert.deepEqual((await loadExperiments(database, userId, today))[0].checkIns, [{ date: today, kept: false, notes: ["Travelling"] }]);
  for (const input of [
    { date: addDays(today, 1), kept: true, notes: [] }, { date: addDays(today, -6), kept: true, notes: [] }, { date: "2026-12-2x", kept: true, notes: [] },
    { date: today, kept: "yes", notes: [] }, { date: today, kept: true }, null,
  ]) assert.equal(await saveCheckIn(database, userId, id, input, today), false, JSON.stringify(input));
  assert.equal(await saveCheckIn(database, otherId, id, { date: today, kept: true, notes: [] }, today), false);
});

test("stopping ends it without an answer and lets another start", async () => {
  const id = (await createExperiment(database, userId, value, today))!;
  assert.equal(await stopExperiment(database, otherId, id, today), false);
  assert.equal(await stopExperiment(database, userId, id, today), true);
  assert.equal(await stopExperiment(database, userId, id, today), false);
  assert.equal((await loadExperiments(database, userId, addDays(today, 90)))[0].status, "stopped");
  assert.equal(await saveCheckIn(database, userId, id, { date: today, kept: true, notes: [] }, today), false);
  assert.ok(await createExperiment(database, userId, value, today));
});

test("experiments are in the download, outlive imported data and go with the account", async () => {
  const id = (await createExperiment(database, userId, value, today))!;
  await saveCheckIn(database, userId, id, { date: today, kept: true, notes: ["Ill"] }, today);
  let text = "";
  for await (const part of (await exportUserData(database, userId))!) text += part;
  const [exported] = JSON.parse(text).experiments;
  assert.equal(exported.change, value.change);
  assert.equal(exported.startDate, value.startDate);
  assert.deepEqual(exported.checkIns, [{ date: today, kept: true, notes: ["Ill"] }]);
  assert.ok(!text.includes(userId) && !text.includes(id));

  await deleteImportedData(database, userId);
  assert.equal((await loadExperiments(database, userId, today)).length, 1);
  assert.equal(await deleteExperiment(database, otherId, id), false);
  await deleteAccount(database, userId);
  assert.equal(await database.experimentCheckIn.count({ where: { experimentId: id } }), 0);
});
