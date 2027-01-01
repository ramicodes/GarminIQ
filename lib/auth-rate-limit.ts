import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { getPrisma } from "@/lib/prisma";

export const AUTH_RATE_LIMIT_WINDOW_SECONDS = 15 * 60;

export type AuthAttemptKind = "login" | "registration" | "owner-bootstrap" | "deletion" | "sign-in-change";

export interface AuthRateLimitInput {
  kind: AuthAttemptKind;
  email?: string;
  clientIp?: string | null;
  secret: string;
}

export interface AuthRateLimitBucket {
  key: string;
  limit: number;
}

export interface AuthRateLimitStore {
  increment(key: string, windowSeconds: number): Promise<number>;
}

const LIMITS: Record<AuthAttemptKind, { email: number; ip: number }> = {
  login: { email: 10, ip: 60 },
  registration: { email: 3, ip: 10 },
  "owner-bootstrap": { email: 3, ip: 5 },
  deletion: { email: 10, ip: 60 },
  "sign-in-change": { email: 10, ip: 60 },
};

function digestBucket(secret: string, scope: string, value: string) {
  return createHmac("sha256", secret)
    .update(`garminiq-auth-rate-limit\0${scope}\0${value}`, "utf8")
    .digest("hex");
}

export function getVercelClientIp(
  forwardedFor: string | null | undefined,
  realIp: string | null | undefined,
) {
  const candidate = forwardedFor?.split(",")[0]?.trim() || realIp?.trim() || "";
  return candidate.length <= 64 && isIP(candidate) ? candidate : null;
}

export function getClientIpFromHeaders(headers: Record<string, unknown> | Headers | undefined) {
  const forwardedFor = headers instanceof Headers
    ? headers.get("x-forwarded-for")
    : typeof headers?.["x-forwarded-for"] === "string"
      ? headers["x-forwarded-for"] as string
      : null;
  const realIp = headers instanceof Headers
    ? headers.get("x-real-ip")
    : typeof headers?.["x-real-ip"] === "string"
      ? headers["x-real-ip"] as string
      : null;
  return getVercelClientIp(forwardedFor, realIp);
}

export function createAuthRateLimitBuckets(input: AuthRateLimitInput): AuthRateLimitBucket[] {
  if (!input.secret) throw new Error("NEXTAUTH_SECRET is required for authentication rate limiting.");
  const limits = LIMITS[input.kind];
  const buckets: AuthRateLimitBucket[] = [];
  const email = input.email?.trim().toLowerCase();
  const clientIp = input.clientIp?.trim();

  if (email && email.length <= 254) {
    buckets.push({
      key: digestBucket(input.secret, `${input.kind}:email`, email),
      limit: limits.email,
    });
  }
  if (clientIp && isIP(clientIp)) {
    buckets.push({
      key: digestBucket(input.secret, `${input.kind}:ip`, clientIp),
      limit: limits.ip,
    });
  }
  return buckets;
}

export async function consumeAuthAttempt(
  input: AuthRateLimitInput,
  store: AuthRateLimitStore,
): Promise<boolean> {
  const buckets = createAuthRateLimitBuckets(input);
  if (!buckets.length) return false;
  const attempts = await Promise.all(
    buckets.map((bucket) => store.increment(bucket.key, AUTH_RATE_LIMIT_WINDOW_SECONDS)),
  );
  return buckets.every((bucket, index) => attempts[index] <= bucket.limit);
}

async function incrementPostgresBucket(key: string, windowSeconds: number) {
  const rows = await getPrisma().$queryRaw<Array<{ attempts: number }>>`
    INSERT INTO "auth_rate_limit_buckets" ("key", "windowStartedAt", "attempts")
    VALUES (
      ${key},
      to_timestamp(floor(extract(epoch from CURRENT_TIMESTAMP) / ${windowSeconds}) * ${windowSeconds}),
      1
    )
    ON CONFLICT ("key") DO UPDATE
    SET
      "windowStartedAt" = CASE
        WHEN "auth_rate_limit_buckets"."windowStartedAt" < EXCLUDED."windowStartedAt"
        THEN EXCLUDED."windowStartedAt"
        ELSE "auth_rate_limit_buckets"."windowStartedAt"
      END,
      "attempts" = CASE
        WHEN "auth_rate_limit_buckets"."windowStartedAt" < EXCLUDED."windowStartedAt"
        THEN 1
        ELSE "auth_rate_limit_buckets"."attempts" + 1
      END
    RETURNING "attempts" AS "attempts"
  `;
  if (!rows[0]) throw new Error("PostgreSQL did not return the auth rate-limit counter.");
  return rows[0].attempts;
}

async function pruneExpiredBuckets() {
  if (Math.random() >= 0.01) return;
  try {
    await getPrisma().$executeRaw`
      WITH stale AS (
        SELECT "key"
        FROM "auth_rate_limit_buckets"
        WHERE "windowStartedAt" < CURRENT_TIMESTAMP - INTERVAL '30 minutes'
        ORDER BY "windowStartedAt"
        LIMIT 250
        FOR UPDATE SKIP LOCKED
      )
      DELETE FROM "auth_rate_limit_buckets" AS buckets
      USING stale
      WHERE buckets."key" = stale."key"
    `;
  } catch (error) {
    console.error(
      "Expired authentication rate-limit counters could not be pruned.",
      error instanceof Error ? error.name : "UnknownError",
    );
  }
}

export async function checkAuthAttempt(input: Omit<AuthRateLimitInput, "secret">) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("NEXTAUTH_SECRET is required for authentication rate limiting.");
  const allowed = await consumeAuthAttempt(
    { ...input, secret },
    { increment: incrementPostgresBucket },
  );
  await pruneExpiredBuckets();
  return allowed;
}
