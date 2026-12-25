import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

interface EncryptedValue {
  version: 1;
  iv: string;
  tag: string;
  ciphertext: string;
}

function getEncryptionKey() {
  const encoded = process.env.GARMIN_TOKEN_ENCRYPTION_KEY;
  if (!encoded) throw new Error("GARMIN_TOKEN_ENCRYPTION_KEY is required to encrypt Garmin tokens.");

  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) {
    throw new Error("GARMIN_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }
  return key;
}

export function encryptGarminToken(value: string) {
  if (!value) throw new Error("Cannot encrypt an empty Garmin token.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const envelope: EncryptedValue = {
    version: 1,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
  return Buffer.from(JSON.stringify(envelope)).toString("base64");
}

export function decryptGarminToken(encrypted: string) {
  let envelope: EncryptedValue;
  try {
    envelope = JSON.parse(Buffer.from(encrypted, "base64").toString("utf8")) as EncryptedValue;
  } catch {
    throw new Error("Stored Garmin token has an invalid encrypted envelope.");
  }
  if (envelope.version !== 1 || !envelope.iv || !envelope.tag || !envelope.ciphertext) {
    throw new Error("Stored Garmin token has an unsupported encrypted envelope.");
  }

  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), Buffer.from(envelope.iv, "base64"));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
