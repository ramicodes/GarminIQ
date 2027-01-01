import assert from "node:assert/strict";
import test from "node:test";
import { addDays, dateFromKey } from "@/lib/dates";
import { toDemoPath } from "@/lib/demo/path";
import { demoViewer } from "@/lib/demo/viewer";
import { loadExperiments } from "@/lib/experiment-data";
import { answerExperiment } from "@/lib/experiments";
import { loadHistory } from "@/lib/history-data";
import { loadOverview } from "@/lib/overview";
import { runningYears } from "@/lib/running-years";
import { unpackSessions } from "@/lib/training";

// A week of weekdays at different times of the year, including a leap day and both ends of a year.
const DAYS = [...Array.from({ length: 7 }, (_, index) => addDays("2027-01-01", index)), "2026-12-31", "2028-02-29", "2027-07-14"];

test("the demo tells the same story on any day", async () => {
  for (const today of DAYS) {
    const now = new Date(dateFromKey(today).getTime() + 9 * 3_600_000);
    const { database, userId } = demoViewer(now);
    const overview = await loadOverview(database, userId, "UTC", now);
    assert.equal(overview.latestDate, today);
    assert.ok(overview.readiness.status === "scored" && overview.readiness.score >= 75 && overview.readiness.score <= 97, `${today}: ${JSON.stringify(overview.readiness)}`);
    assert.deepEqual(overview.alerts.map(({ type }) => type), ["UNUSUAL_NIGHT"], today);
    assert.ok(overview.relationships.some(({ verdict }) => ["weak", "moderate", "strong"].includes(verdict)), today);

    const [history, experiments] = await Promise.all([loadHistory(database, userId, "UTC", now), loadExperiments(database, userId, today)]);
    assert.deepEqual(experiments.map(({ id, status }) => `${id} ${status}`), ["easy-runs running", "caffeine answered", "screens answered"]);
    const answers = experiments.slice(1).map((item) => answerExperiment(history.days, history.training, item).direction);
    assert.deepEqual(answers, ["up", "none"], today);
    const years = runningYears(unpackSessions(history.sessions), today, history.firstDay);
    assert.ok(years.slice(0, 3).every(({ km }) => km > 500 && km < 2000), `${today}: ${years.map(({ km }) => km)}`);
  }
});

test("the demo never offers the assistant, which is billed per question", () => {
  assert.equal(demoViewer().assistant, false);
});

test("dashboard addresses stay inside the demo", () => {
  assert.equal(toDemoPath("/dashboard"), "/demo");
  assert.equal(toDemoPath("/dashboard/calendar?d=2027-01-01"), "/demo/calendar?d=2027-01-01");
  assert.equal(toDemoPath("/dashboard/metrics#hrv"), "/demo/metrics#hrv");
  assert.equal(toDemoPath("/dashboard/settings#profile"), "/demo/setup");
  assert.equal(toDemoPath("/"), "/");
  assert.equal(toDemoPath("/dashboards"), "/dashboards");
});
