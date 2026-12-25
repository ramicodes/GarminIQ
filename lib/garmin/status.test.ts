import assert from "node:assert/strict";
import test from "node:test";
import { connectionNotice, type ConnectionHealth } from "./status";

const now = new Date("2026-12-25T08:00:00.000Z");
const daysFromNow = (days: number) => new Date(now.getTime() + days * 86_400_000);
const healthy: ConnectionHealth = {
  hasApiKey: true,
  apiKeyExpiresAt: daysFromNow(60),
  lastSyncAt: daysFromNow(-0.5),
  lastSyncError: null,
  connectedAt: daysFromNow(-30),
};
const notice = (change: Partial<ConnectionHealth>) => connectionNotice({ ...healthy, ...change }, "Asia/Dubai", now);

test("stays quiet when Garmin is healthy or not connected", () => {
  assert.equal(notice({}), null);
  assert.equal(connectionNotice(null, "Asia/Dubai", now), null);
  assert.equal(notice({ lastSyncAt: null, connectedAt: now }), null);
});

test("warns before and after the key expires", () => {
  assert.match(notice({ apiKeyExpiresAt: daysFromNow(6) }) ?? "", /expires on Dec 31/);
  assert.equal(notice({ apiKeyExpiresAt: daysFromNow(8) }), null);
  assert.match(notice({ apiKeyExpiresAt: daysFromNow(-1) }) ?? "", /has expired/);
  assert.match(notice({ hasApiKey: false }) ?? "", /Add your Garmin API key/);
});

test("reports failed and stalled syncs", () => {
  assert.match(notice({ lastSyncError: "Garmin could not be reached." }) ?? "", /failed: Garmin could not be reached/);
  assert.match(notice({ lastSyncAt: daysFromNow(-3) }) ?? "", /last synced on Dec 22/);
});
