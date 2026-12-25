import assert from "node:assert/strict";
import test from "node:test";
import {
  exchangeGarminPersonalApiKey,
  GARMIN_PERSONAL_API_TOKEN_URL,
  GarminPersonalApiError,
} from "./personal-api";

test("exchanges a Personal API key without persisting or exposing it", async () => {
  let requestUrl = "";
  let request: RequestInit | undefined;
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const jwt = `eyJhbGciOiJSUzI1NiJ9.${Buffer.from(JSON.stringify({ exp: expiresAt })).toString("base64url")}.c2lnbmF0dXJl`;
  const token = await exchangeGarminPersonalApiKey(" user-api-key ", async (url, init) => {
    requestUrl = String(url);
    request = init;
    return new Response(` ${jwt}\n`, { headers: { "Content-Type": "text/plain" } });
  });

  assert.equal(requestUrl, GARMIN_PERSONAL_API_TOKEN_URL);
  assert.equal(request?.method, "POST");
  assert.equal(new Headers(request?.headers).get("authorization"), "ApiKey user-api-key");
  assert.equal(new Headers(request?.headers).get("accept"), "*/*");
  assert.equal(request?.redirect, "error");
  assert.equal(token.accessToken, jwt);
  assert.equal(token.expiresAt?.getTime(), expiresAt * 1000);
});

test("rejects JWTs with missing or expired expiration metadata", async () => {
  for (const claims of [{}, { exp: 1 }, { exp: "not-a-number" }]) {
    const jwt = `eyJhbGciOiJSUzI1NiJ9.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.c2lnbmF0dXJl`;
    await assert.rejects(
      exchangeGarminPersonalApiKey("valid-key", async () => new Response(jwt)),
      /unexpected token response/i,
    );
  }
});

test("rejects unsuccessful and unexpected Garmin token responses", async () => {
  await assert.rejects(
    exchangeGarminPersonalApiKey("valid-key", async () => new Response(null, { status: 401 })),
    (error: unknown) => error instanceof GarminPersonalApiError && error.status === 401,
  );
  await assert.rejects(
    exchangeGarminPersonalApiKey("valid-key", async () => Response.json({ token: "wrong-shape" })),
    /unexpected token response/i,
  );
  await assert.rejects(
    exchangeGarminPersonalApiKey("bad\nkey"),
    /valid Garmin Personal API key/i,
  );
});
