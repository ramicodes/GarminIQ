import assert from "node:assert/strict";
import test from "node:test";
import {
  assertDemoSeedAllowed,
  isOwnerBootstrapTokenConfigured,
  isPublicRegistrationEnabled,
  matchesOwnerBootstrapToken,
  parseRegistrationInput,
  readBoundedJsonRequest,
} from "./registration";

test("public registration is closed by default in production and can be explicitly enabled", () => {
  assert.equal(isPublicRegistrationEnabled("production", undefined), false);
  assert.equal(isPublicRegistrationEnabled("production", "true"), true);
  assert.equal(isPublicRegistrationEnabled("production", "TRUE"), true);
  assert.equal(isPublicRegistrationEnabled("production", "yes"), false);
});

test("public registration remains enabled by default for local development", () => {
  assert.equal(isPublicRegistrationEnabled("development", undefined), true);
  assert.equal(isPublicRegistrationEnabled("development", "false"), false);
});

test("demo seeding is forbidden in production", () => {
  assert.doesNotThrow(() => assertDemoSeedAllowed("development"));
  assert.throws(() => assertDemoSeedAllowed("production"), /disabled in production/);
});

test("owner bootstrap token requires a long secret and uses exact matching", () => {
  const token = "0123456789abcdef0123456789abcdef";
  assert.equal(isOwnerBootstrapTokenConfigured(token), true);
  assert.equal(isOwnerBootstrapTokenConfigured("too-short"), false);
  assert.equal(matchesOwnerBootstrapToken(token, token), true);
  assert.equal(matchesOwnerBootstrapToken(`${token}x`, token), false);
  assert.equal(matchesOwnerBootstrapToken(token, undefined), false);
});

test("signup parsing normalizes email and rejects malformed profile credentials", () => {
  assert.deepEqual(parseRegistrationInput({
    email: " Owner@Example.com ",
    name: " Owner ",
    password: "a-secure-password",
    bootstrapToken: "ignored-by-signup-parser",
  }), {
    ok: true,
    value: { email: "owner@example.com", name: "Owner", password: "a-secure-password" },
  });
  assert.equal(parseRegistrationInput({ email: "bad", password: "short" }).ok, false);
});

test("auth request parsing enforces the byte limit even without Content-Length", async () => {
  const allowed = await readBoundedJsonRequest(
    new Request("https://example.test", { method: "POST", body: JSON.stringify({ email: "owner@example.com" }) }),
    128,
  );
  assert.deepEqual(allowed, { ok: true, value: { email: "owner@example.com" } });

  const oversized = await readBoundedJsonRequest(
    new Request("https://example.test", { method: "POST", body: "x".repeat(256) }),
    128,
  );
  assert.deepEqual(oversized, { ok: false, reason: "too-large" });

  const invalid = await readBoundedJsonRequest(
    new Request("https://example.test", { method: "POST", body: "{invalid" }),
    128,
  );
  assert.deepEqual(invalid, { ok: false, reason: "invalid" });
});
