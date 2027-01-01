import assert from "node:assert/strict";
import test from "node:test";
import { googleCredentials, isRecentSignIn, RECENT_SIGN_IN_MS } from "./google-sign-in";

test("Google is offered only when both values are set", () => {
  assert.deepEqual(googleCredentials(" id ", "secret"), { clientId: "id", clientSecret: "secret" });
  for (const [id, secret] of [["", "secret"], ["id", ""], ["id", " "]]) assert.equal(googleCredentials(id, secret), null);
});

test("a sign-in counts as recent for ten minutes, and never when its time is unknown or ahead", () => {
  const now = 1_800_000_000_000;
  assert.equal(isRecentSignIn(now - RECENT_SIGN_IN_MS, now), true);
  assert.equal(isRecentSignIn(now - RECENT_SIGN_IN_MS - 1, now), false);
  assert.equal(isRecentSignIn(undefined, now), false);
  assert.equal(isRecentSignIn(now + 1, now), false);
});
