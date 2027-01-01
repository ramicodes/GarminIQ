import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, beforeEach } from "node:test";
import { loadAssistantData } from "../assistant-context";
import { addQuestion, countQuestion, deleteConversation, listConversations, loadConversation, MAX_QUESTIONS_PER_CONVERSATION, saveAnswer, setAgreement } from "../assistant-store";
import type { AssistantMessage } from "../assistant";
import { dateFromKey } from "../dates";
import { getPrisma } from "../prisma";
import { applyRetention } from "../retention";
import { deleteAccount, deleteImportedData, exportUserData } from "../user-data";

// Needs a migrated PostgreSQL database in DATABASE_URL. Creates and removes its own accounts.
const today = "2026-12-24";
const database = getPrisma();
const users: string[] = [];
let userId = "";
let otherId = "";
const addAccount = async () => {
  const { id } = await database.user.create({ data: { email: `assistant-${randomUUID()}@example.test`, assistantAgreedTo: "anthropic" } });
  users.push(id);
  return id;
};
const ask = (conversationId: string, messageId: string, text = "How did I sleep?") => addQuestion(database, userId, { conversationId, messageId, text });
const answer = (id: string): AssistantMessage => ({ id, role: "assistant", parts: [{ type: "text", text: `Answer ${id}` }] });
beforeEach(async () => { [userId, otherId] = [await addAccount(), await addAccount()]; });
after(async () => {
  await database.user.deleteMany({ where: { id: { in: users } } });
  await database.$disconnect();
});

test("the daily limit holds when questions arrive together, and is per account and day", async () => {
  const results = await Promise.all(Array.from({ length: 6 }, () => countQuestion(database, userId, today, 4)));
  assert.equal(results.filter(Boolean).length, 4);
  assert.equal(await countQuestion(database, otherId, today, 4), true);
  assert.equal(await countQuestion(database, userId, "2026-12-25", 4), true);
});

test("a conversation grows, a repeated question replaces its answer, and others can't reach it", async () => {
  const id = randomUUID();
  const first = await ask(id, "question1") as AssistantMessage[];
  await saveAnswer(database, userId, id, [...first, answer("a1")]);
  const second = await ask(id, "question2") as AssistantMessage[];
  assert.deepEqual(second.map((message) => message.id), ["question1", "a1", "question2"]);
  const again = await ask(id, "question1", "Asked again") as AssistantMessage[];
  assert.deepEqual(again.map((message) => message.id), ["question1"]);

  assert.equal(await loadConversation(database, otherId, id), null);
  assert.equal(await addQuestion(database, otherId, { conversationId: id, messageId: "question9", text: "Mine now?" }), "taken");
  await saveAnswer(database, otherId, id, []);
  assert.equal(await deleteConversation(database, otherId, id), false);
  assert.equal((await loadConversation(database, userId, id))?.length, 1);
  assert.deepEqual((await listConversations(database, userId)).map(({ title }) => title), ["How did I sleep?"]);
});

test("a long conversation stops, and an answer doesn't bring a deleted one back", async () => {
  const id = randomUUID();
  await ask(id, "question0");
  await saveAnswer(database, userId, id, Array.from({ length: MAX_QUESTIONS_PER_CONVERSATION }, (_, index) => ({ id: `question${index}`, role: "user", parts: [{ type: "text", text: "?" }] })));
  assert.equal(await ask(id, "one-more-question"), "full");
  assert.equal(await deleteConversation(database, userId, id), true);
  await saveAnswer(database, userId, id, [answer("late")]);
  assert.equal(await loadConversation(database, userId, id), null);
});

test("conversations are in the download and go when the data, the agreement or the account does", async () => {
  const id = randomUUID();
  const count = (owner = userId) => database.assistantConversation.count({ where: { userId: owner } });
  await ask(id, "question1", "A private question");
  let text = "";
  for await (const part of (await exportUserData(database, userId))!) text += part;
  assert.equal(JSON.parse(text).assistantConversations[0].title, "A private question");

  await setAgreement(database, userId, null);
  assert.equal(await count(), 0);
  assert.equal((await database.user.findUniqueOrThrow({ where: { id: userId } })).assistantAgreedTo, null);

  await ask(id, "question1");
  await deleteImportedData(database, userId);
  assert.equal(await count(), 0);

  await ask(id, "question1");
  await database.user.update({ where: { id: userId }, data: { retentionDays: 90 } });
  await applyRetention(database, userId);
  assert.equal(await count(), 1);
  await applyRetention(database, userId, new Date(Date.now() + 100 * 86_400_000));
  assert.equal(await count(), 0);

  await ask(id, "question1");
  await countQuestion(database, userId, today);
  await deleteAccount(database, userId);
  assert.equal(await count(), 0);
});

test("the assistant sees only the account that asks", async () => {
  await database.dailyMetric.create({ data: { userId, date: dateFromKey(today), hrvMs: 61 } });
  await database.dailyMetric.create({ data: { userId: otherId, date: dateFromKey("2026-12-23"), hrvMs: 99 } });
  const data = (await loadAssistantData(database, userId, new Date("2026-12-24T12:00:00Z")))!;
  assert.deepEqual(data.days.flatMap(({ date, hrvMs }) => (hrvMs === null ? [] : [[date, hrvMs]])), [[today, 61]]);
  assert.equal(await loadAssistantData(database, "nobody"), null);
});
