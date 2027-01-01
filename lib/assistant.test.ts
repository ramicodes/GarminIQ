import assert from "node:assert/strict";
import test from "node:test";
import { readFailure } from "../components/dashboard/assistant/request";
import { toBlocks } from "../components/dashboard/assistant/answer-text";
import { assistantInstructions, assistantTools, MAX_QUESTION_LENGTH, type AssistantMessage } from "./assistant";
import { dailyReadings, describeToday, experimentOutlook, listSessions, MAX_DAILY_ROWS, periodAverages, type AssistantData } from "./assistant-context";
import { assistantFor } from "./assistant-model";
import { readQuestion, toModelMessages, withoutReadings } from "./assistant-store";
import { addDays, lastDays } from "./dates";
import { computeReadiness } from "./readiness";
import { testRelationships } from "./relationships";
import type { Session } from "./training";

const today = "2026-12-24";
const days = lastDays(today, 200).map((date, index) => ({
  date,
  // The last week is clearly lower than the steady months before it.
  hrvMs: index >= 193 ? 40 : 60 + (index % 5),
  restingHeartRateBpm: 50 + (index % 3), sleepScore: 78 + (index % 7), sleepDurationMin: 430 + (index % 6) * 8,
  steps: 9000, stressAvg: 30 + (index % 4), spo2Avg: null, bodyBattery: null,
}));
const run = (id: string, day: string, minutes: number, km: number): Session =>
  ({ id, day, time: "06:10", type: "Running", sport: "run", minutes, km, heartRate: 150, maxHeartRate: 171, climb: 20, calories: 500 });
const sessions = [run("0", today, 50, 10), run("1", addDays(today, -1), 30.5, 5), { ...run("2", addDays(today, -40), 60, 0), type: "Strength Training", sport: "strength" as const, km: null }];
const training = new Map(sessions.map(({ day, minutes }) => [day, Math.round(minutes)]));
const records = days.map((day) => ({ ...day, trainingMinutes: training.get(day.date) ?? 0 }));
const data: AssistantData = {
  today, timeZone: "Asia/Dubai", firstDay: days[0].date, ageYears: 40, profile: { sex: null, trainingBackground: null, goal: "endurance" },
  days, sessions, training, readiness: computeReadiness(records), relationships: testRelationships(records), alerts: [], experiments: [],
};

test("nobody gets the assistant unless they are named and a key is set", () => {
  const key = { ANTHROPIC_API_KEY: "key" };
  assert.equal(assistantFor("rami@example.test", key), null);
  assert.equal(assistantFor("rami@example.test", { ASSISTANT_ALLOWED_EMAILS: "rami@example.test" }), null);
  assert.equal(assistantFor("demo@example.test", { ...key, ASSISTANT_ALLOWED_EMAILS: "rami@example.test" }), null);
  assert.equal(assistantFor("", { ...key, ASSISTANT_ALLOWED_EMAILS: "," }), null);
  assert.equal(assistantFor("Rami@Example.test", { ...key, ASSISTANT_ALLOWED_EMAILS: "other@example.test, rami@example.test" })?.id, "anthropic");
  assert.equal(assistantFor("rami@example.test", { OPENAI_API_KEY: "key", ASSISTANT_ALLOWED_EMAILS: "rami@example.test" })?.id, "openai");
});

test("the summary repeats the app's own conclusions", () => {
  const text = describeToday(data);
  assert.match(text, /HRV: latest 40 ms on 2026-12-24; 7-day average 40 ms from 7 readings; usual level 62 ms.*clearly lower, the unfavourable direction/);
  assert.match(text, /Resting heart rate:.*week against usual: within ordinary variation/);
  assert.ok(data.readiness.status === "scored" && text.includes(`Readiness: ${data.readiness.score} out of 100`));
  assert.match(text, /past 7 days: 1h 21m: Running 2 \(1h 21m\)/);
  assert.match(text, /at least 7h 00m of sleep/);
  assert.ok(assistantInstructions(data).endsWith(text));
});

test("missing data is described as missing", () => {
  const empty = days.map((day) => ({ ...day, hrvMs: null, restingHeartRateBpm: null, sleepScore: null, sleepDurationMin: null, steps: null, stressAvg: null }));
  const text = describeToday({ ...data, days: empty, sessions: [], training: new Map(), ageYears: null, readiness: computeReadiness([]), relationships: testRelationships([]) });
  assert.match(text, /No readings are stored yet/);
  assert.match(text, /HRV: latest none in the past week; too few readings/);
  assert.doesNotMatch(text, /NaN|undefined|null/);
  assert.match(dailyReadings({ ...data, days: empty }, { from: today, to: today }), /2026-12-24 \| - \| - \| - \| - \| - \| - \| 50/);
});

test("tools return the stored numbers and stay within their limits", () => {
  const daily = dailyReadings(data, { from: "2020-01-01", to: "2030-01-01" });
  assert.match(daily, new RegExp(`Only the last ${MAX_DAILY_ROWS} of these 200 days`));
  assert.equal(daily.split("\n").filter((line) => /^\d{4}-/.test(line)).length, MAX_DAILY_ROWS);
  assert.match(daily, /2026-12-24 \| 40 ms/);

  const months = periodAverages(data, { from: "2026-12-01", to: today, by: "month" });
  assert.match(months, /2026-12-01 \| 24 \| .*\(24\).* \| 2 \| 1h 21m \| 15\.0 km/);
  assert.match(periodAverages(data, { from: "2026-12-17", to: today, by: "week" }), /2026-12-17 \| 4 .*\n2026-12-21 \| 4 /);

  const runs = listSessions(data, { from: "2026-12-01", to: today, sport: "run" });
  assert.match(runs, /^2 sessions\./);
  assert.match(runs, /2026-12-24 06:10 \| Running \| 50 min \| 10 km \| 5:00 \/km \| 150 bpm/);
  assert.match(listSessions(data, { from: "2026-12-01", to: today, sport: "swim" }), /No sessions/);
});

test("impossible date ranges are explained, not guessed", () => {
  for (const [from, to] of [["2026-02-30", today], ["yesterday", today], [today, "2026-12-01"], ["2010-01-01", "2010-02-01"]]) {
    for (const answer of [dailyReadings(data, { from, to }), periodAverages(data, { from, to, by: "week" }), listSessions(data, { from, to })]) assert.doesNotMatch(answer, /\|/, `${from} ${to}`);
  }
});

test("a suggested experiment says what it would take to see a change", () => {
  assert.match(experimentOutlook(data, { measure: "sleepDurationMin", days: 28 }), /4 weeks: about \d+ minutes/);
  const running = { id: "1", change: "No caffeine", measure: "hrvMs", hoped: "up", startDate: today, days: 28, stoppedOn: null, addedOn: today, status: "running", checkIns: [] } as const;
  assert.match(experimentOutlook({ ...data, experiments: [{ ...running, checkIns: [] }] }, { measure: "hrvMs", days: 28 }), /finish or stop the running experiment "No caffeine"/);
  const schema = assistantTools(data).suggestExperiment.inputSchema as unknown as { safeParse: (input: unknown) => { success: boolean } };
  assert.equal(schema.safeParse({ change: "In bed by 10 PM", measure: "sleepDurationMin", hoped: "up", days: 28 }).success, true);
  assert.equal(schema.safeParse({ change: "In bed by 10 PM", measure: "steps", hoped: "up", days: 28 }).success, false);
  assert.equal(schema.safeParse({ change: "In bed by 10 PM", measure: "hrvMs", hoped: "up", days: 30 }).success, false);
});

test("questions are checked before they cost anything", () => {
  const valid = { conversationId: "abcdefgh12345678", messageId: "msg-12345678", text: " How did I sleep? " };
  assert.equal(readQuestion(valid)?.text, "How did I sleep?");
  for (const change of [{ text: "  " }, { text: "a".repeat(MAX_QUESTION_LENGTH + 1) }, { text: 3 }, { conversationId: "../x" }, { messageId: undefined }]) assert.equal(readQuestion({ ...valid, ...change }), null);
  assert.equal(readQuestion(null), null);
});

test("looked-up readings are neither stored nor sent again", () => {
  const answer = {
    id: "a1", role: "assistant",
    parts: [
      { type: "step-start" },
      { type: "tool-dailyReadings", toolCallId: "t1", state: "output-available", input: { from: today, to: today }, output: "secret readings" },
      { type: "text", text: "You slept well.", providerMetadata: { anthropic: {} } },
      { type: "tool-sessions", toolCallId: "t2", state: "output-error", input: {}, errorText: "secret readings" },
    ],
  } as unknown as AssistantMessage;
  const stored = withoutReadings(answer);
  assert.doesNotMatch(JSON.stringify(stored), /secret/);
  assert.deepEqual(stored.parts.map(({ type }) => type), ["tool-dailyReadings", "text"]);
  assert.deepEqual(toModelMessages([{ id: "q1", role: "user", parts: [{ type: "text", text: "Sleep?" }] }, stored, { id: "a2", role: "assistant", parts: [] }]),
    [{ role: "user", content: "Sleep?" }, { role: "assistant", content: "You slept well." }]);
});

test("answers are split into paragraphs and lists", () => {
  assert.deepEqual(toBlocks("## Summary\nFirst line\ncontinues.\n\n- one\n\n- two\n  more\n\n1. a\n2. b\nAfter"), [
    { kind: "text", lines: ["Summary First line continues."], start: 1 },
    { kind: "bullets", lines: ["one", "two more"], start: 1 },
    { kind: "numbers", lines: ["a", "b After"], start: 1 },
  ]);
  assert.deepEqual(toBlocks("1. a\n\nWhy.\n\n2. b").at(-1), { kind: "numbers", lines: ["b"], start: 2 });
});

test("failures are shown in plain words", () => {
  assert.equal(readFailure(JSON.stringify({ error: "Turn the assistant on first." })), "Turn the assistant on first.");
  assert.match(readFailure("The assistant could not finish its answer. Try again in a moment."), /^The assistant/);
  assert.match(readFailure("Failed to fetch"), /Could not reach the server/);
});
