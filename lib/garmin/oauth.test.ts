import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { createOAuth1AuthorizationHeader, encodeRfc3986 } from "./oauth";

test("encodes RFC 3986 reserved characters", () => {
  assert.equal(encodeRfc3986("Ladies + Gentlemen"), "Ladies%20%2B%20Gentlemen");
  assert.equal(encodeRfc3986("!*'()"), "%21%2A%27%28%29");
});

test("creates a deterministic OAuth 1.0a HMAC-SHA1 authorization header", () => {
  const header = createOAuth1AuthorizationHeader({
    method: "POST",
    url: "https://api.example.test/v1/resource?b=two%20words&a=1",
    credentials: {
      consumerKey: "client key",
      consumerSecret: "client secret",
      token: "user token",
      tokenSecret: "user secret",
    },
    additionalParams: { status: "Hello there" },
    nonce: "fixed-nonce",
    timestamp: "1700000000",
  });
  const signature = header.match(/oauth_signature="([^"]+)"/)?.[1];

  assert.ok(signature);
  assert.equal(decodeURIComponent(header.match(/oauth_consumer_key="([^"]+)"/)?.[1] ?? ""), "client key");
  assert.equal(header.includes("user secret"), false);
  assert.match(decodeURIComponent(signature), /^[A-Za-z0-9+/]+=*$/);

  const sameHeader = createOAuth1AuthorizationHeader({
    method: "POST",
    url: "https://api.example.test/v1/resource?b=two%20words&a=1",
    credentials: {
      consumerKey: "client key",
      consumerSecret: "client secret",
      token: "user token",
      tokenSecret: "user secret",
    },
    additionalParams: { status: "Hello there" },
    nonce: "fixed-nonce",
    timestamp: "1700000000",
  });
  assert.equal(signature, sameHeader.match(/oauth_signature="([^"]+)"/)?.[1]);
  assert.equal(
    decodeURIComponent(signature),
    createHmac("sha1", "client%20secret&user%20secret").update(
      [
        "POST",
        "https%3A%2F%2Fapi.example.test%2Fv1%2Fresource",
        encodeRfc3986(
          "a=1&b=two%20words&oauth_consumer_key=client%20key&oauth_nonce=fixed-nonce&oauth_signature_method=HMAC-SHA1&oauth_timestamp=1700000000&oauth_token=user%20token&oauth_version=1.0&status=Hello%20there",
        ),
      ].join("&"),
    ).digest("base64"),
  );
});

test("matches the RFC 5849 temporary-credential request signature", () => {
  const header = createOAuth1AuthorizationHeader({
    method: "POST",
    url: "https://photos.example.net/initiate",
    credentials: {
      consumerKey: "dpf43f3p2l4k3l03",
      consumerSecret: "kd94hf93k423kf44",
    },
    additionalParams: { oauth_callback: "http://printer.example.com/ready" },
    nonce: "wIjqoS",
    timestamp: "137131200",
    oauthVersion: null,
  });

  assert.equal(
    decodeURIComponent(header.match(/oauth_signature="([^"]+)"/)?.[1] ?? ""),
    "74KNZJeDHnMBp0EMJ9ZHt/XKycU=",
  );
});
