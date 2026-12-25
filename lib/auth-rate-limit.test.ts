import assert from "node:assert/strict";
import test from "node:test";
import {
  AUTH_RATE_LIMIT_WINDOW_SECONDS,
  consumeAuthAttempt,
  createAuthRateLimitBuckets,
  getClientIpFromHeaders,
  getVercelClientIp,
  type AuthRateLimitStore,
} from "./auth-rate-limit";

class TestCounterStore implements AuthRateLimitStore {
  private readonly counts = new Map<string, number>();

  async increment(key: string) {
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    return count;
  }
}

test("rate-limit keys are keyed hashes, not stored email or IP values", () => {
  const buckets = createAuthRateLimitBuckets({
    kind: "login",
    email: "Person@example.com",
    clientIp: "203.0.113.8",
    secret: "test-secret",
  });
  assert.equal(buckets.length, 2);
  assert.ok(buckets.every(({ key }) => /^[a-f0-9]{64}$/.test(key)));
  assert.ok(buckets.every(({ key }) => !key.includes("Person") && !key.includes("203.0.113.8")));
  assert.notDeepEqual(
    buckets,
    createAuthRateLimitBuckets({
      kind: "login",
      email: "person@example.com",
      clientIp: "203.0.113.8",
      secret: "rotated-secret",
    }),
  );
  assert.equal(AUTH_RATE_LIMIT_WINDOW_SECONDS, 900);
});

test("Vercel-provided client addresses are parsed safely", () => {
  assert.equal(getVercelClientIp("203.0.113.8, 10.0.0.1", "192.0.2.1"), "203.0.113.8");
  assert.equal(getVercelClientIp("", "2001:db8::1"), "2001:db8::1");
  assert.equal(getVercelClientIp("not-an-ip", null), null);
  assert.equal(getClientIpFromHeaders(new Headers({ "x-forwarded-for": "198.51.100.2" })), "198.51.100.2");
});

test("concurrent credential attempts share persistent-policy account and IP ceilings", async () => {
  const store = new TestCounterStore();
  const attempts = await Promise.all(
    Array.from({ length: 20 }, () => consumeAuthAttempt({
      kind: "login",
      email: "owner@example.com",
      clientIp: "203.0.113.9",
      secret: "test-secret",
    }, store)),
  );

  assert.equal(attempts.filter(Boolean).length, 10);
  assert.equal(attempts.filter((allowed) => !allowed).length, 10);
});

test("registration and bootstrap use stricter limits than credentials", () => {
  const secret = "test-secret";
  assert.deepEqual(
    createAuthRateLimitBuckets({ kind: "registration", email: "a@example.com", secret }).map(({ limit }) => limit),
    [3],
  );
  assert.deepEqual(
    createAuthRateLimitBuckets({ kind: "owner-bootstrap", clientIp: "192.0.2.8", secret }).map(({ limit }) => limit),
    [5],
  );
  assert.equal(createAuthRateLimitBuckets({ kind: "login", email: "a@example.com", secret })[0].limit, 10);
});
