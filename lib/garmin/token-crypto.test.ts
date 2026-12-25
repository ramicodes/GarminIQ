import assert from "node:assert/strict";
import test from "node:test";
import { decryptGarminToken, encryptGarminToken } from "./token-crypto";

test("encrypts tokens and rejects tampering", () => {
  const originalKey = process.env.GARMIN_TOKEN_ENCRYPTION_KEY;
  process.env.GARMIN_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  try {
    const encrypted = encryptGarminToken("private-token-value");
    assert.notEqual(encrypted, "private-token-value");
    assert.equal(decryptGarminToken(encrypted), "private-token-value");

    const envelope = JSON.parse(Buffer.from(encrypted, "base64").toString("utf8")) as {
      ciphertext: string;
    };
    envelope.ciphertext = Buffer.alloc(20, 0).toString("base64");
    assert.throws(() => decryptGarminToken(Buffer.from(JSON.stringify(envelope)).toString("base64")));
  } finally {
    if (originalKey === undefined) delete process.env.GARMIN_TOKEN_ENCRYPTION_KEY;
    else process.env.GARMIN_TOKEN_ENCRYPTION_KEY = originalKey;
  }
});
