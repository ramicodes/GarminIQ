import assert from "node:assert/strict";
import test from "node:test";
import { parseGarminWebhookEnvelope } from "./webhook";

test("accepts ping and idempotent push envelopes", () => {
  assert.deepEqual(parseGarminWebhookEnvelope({ type: "ping" }), { type: "ping" });
  assert.deepEqual(
    parseGarminWebhookEnvelope({ type: "push", eventId: "evt-1", payload: [{ sample: 1 }] }),
    { type: "push", eventId: "evt-1", payload: [{ sample: 1 }] },
  );
});

test("rejects malformed or oversized push identifiers and non-object payloads", () => {
  assert.equal(parseGarminWebhookEnvelope([]), null);
  assert.equal(parseGarminWebhookEnvelope({ type: "push", eventId: "", payload: {} }), null);
  assert.equal(parseGarminWebhookEnvelope({ type: "push", eventId: "x".repeat(201), payload: {} }), null);
  assert.equal(parseGarminWebhookEnvelope({ type: "push", eventId: "evt-1", payload: null }), null);
  assert.equal(parseGarminWebhookEnvelope({ type: "unknown" }), null);
});
