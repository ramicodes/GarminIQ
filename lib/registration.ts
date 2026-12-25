import { timingSafeEqual } from "node:crypto";

export function isPublicRegistrationEnabled(
  nodeEnvironment = process.env.NODE_ENV,
  setting = process.env.ALLOW_PUBLIC_REGISTRATION,
) {
  if (nodeEnvironment === "production") return setting?.trim().toLowerCase() === "true";
  return setting?.trim().toLowerCase() !== "false";
}

export interface RegistrationInput {
  email: string;
  name: string | null;
  password: string;
}

export type BoundedJsonRequestResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: "invalid" | "too-large" };

export async function readBoundedJsonRequest(
  request: Request,
  maxBytes: number,
): Promise<BoundedJsonRequestResult> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new RangeError("maxBytes must be a positive safe integer.");
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) return { ok: false, reason: "invalid" };
    if (BigInt(contentLength) > BigInt(maxBytes)) return { ok: false, reason: "too-large" };
  }

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, reason: "invalid" };

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // The size limit is definitive even if the client has already disconnected.
        }
        return { ok: false, reason: "too-large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "invalid" };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { ok: true, value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}

export function parseRegistrationInput(
  input: unknown,
): { ok: true; value: RegistrationInput } | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Enter a valid registration form." };
  }

  const body = input as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { ok: false, error: "Enter a valid email address." };
  }
  if (name.length > 80) {
    return { ok: false, error: "Name must be 80 characters or fewer." };
  }
  if (password.length < 12 || password.length > 128) {
    return { ok: false, error: "Use a password between 12 and 128 characters." };
  }

  return { ok: true, value: { email, name: name || null, password } };
}

export const OWNER_BOOTSTRAP_CLAIM_ID = "initial-owner";

export function isOwnerBootstrapTokenConfigured(token = process.env.OWNER_BOOTSTRAP_TOKEN) {
  return typeof token === "string" && Buffer.byteLength(token, "utf8") >= 32;
}

export function matchesOwnerBootstrapToken(
  provided: string,
  expected = process.env.OWNER_BOOTSTRAP_TOKEN,
) {
  if (
    typeof expected !== "string" ||
    !isOwnerBootstrapTokenConfigured(expected) ||
    provided.length > 256
  ) {
    return false;
  }
  const providedBuffer = Buffer.from(provided, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer);
}

export function assertDemoSeedAllowed(nodeEnvironment = process.env.NODE_ENV) {
  if (nodeEnvironment === "production") {
    throw new Error("The demo seed is disabled in production.");
  }
}
