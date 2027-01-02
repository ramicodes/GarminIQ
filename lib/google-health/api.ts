import { createHash } from "node:crypto";

const API = "https://health.googleapis.com/v4/users/me";
const AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const REVOKE = "https://oauth2.googleapis.com/revoke";
const REQUEST_TIMEOUT_MS = 30_000;
/** Far more pages than a window can hold; reporting a failure is safer than looping or keeping part of the list. */
const MAX_PAGES = 60;

export const GOOGLE_HEALTH_SCOPES = ["sleep", "health_metrics_and_measurements", "activity_and_fitness"]
  .map((name) => `https://www.googleapis.com/auth/googlehealth.${name}.readonly`);

export type GoogleHealthProblem = "not-linked" | "access-ended" | "rate-limited" | "unavailable";

const MESSAGES: Record<GoogleHealthProblem, string> = {
  "not-linked": "That Google account has no Google Health profile yet. Set up the Google Health app on your phone with it, then try again.",
  "access-ended": "Google Health access has ended. Connect it again in Settings.",
  "rate-limited": "Google Health asked for a pause. Wait a few minutes before trying again.",
  unavailable: "Google Health could not return your data. Try again later.",
};

export class GoogleHealthError extends Error {
  constructor(readonly problem: GoogleHealthProblem) {
    super(MESSAGES[problem]);
    this.name = "GoogleHealthError";
  }
}

/** A client of its own, in a Google Cloud project apart from sign-in. Null hides Google Health everywhere. */
export function googleHealthCredentials(
  clientId = process.env.GOOGLE_HEALTH_CLIENT_ID,
  clientSecret = process.env.GOOGLE_HEALTH_CLIENT_SECRET,
) {
  const id = clientId?.trim();
  const secret = clientSecret?.trim();
  return id && secret ? { clientId: id, clientSecret: secret } : null;
}
export type GoogleHealthCredentials = NonNullable<ReturnType<typeof googleHealthCredentials>>;

export const redirectAddress = (requestUrl: string) =>
  new URL("/api/google-health/callback", process.env.NEXTAUTH_URL || requestUrl).toString();

export function authorizeAddress({ clientId, redirectUri, state, verifier }: { clientId: string; redirectUri: string; state: string; verifier: string }) {
  return `${AUTHORIZE}?${new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_HEALTH_SCOPES.join(" "),
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    // Together these make Google return a refresh token every time, which daily sync needs.
    access_type: "offline",
    prompt: "consent select_account",
  })}`;
}

async function request(url: string, init: RequestInit, fetcher: typeof fetch) {
  let response: Response;
  let body: unknown;
  try {
    response = await fetcher(url, { ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    body = await response.json().catch(() => null);
  } catch {
    throw new GoogleHealthError("unavailable");
  }
  return { response, body: (body && typeof body === "object" ? body : {}) as Record<string, unknown> };
}

async function requestToken(credentials: GoogleHealthCredentials, parameters: Record<string, string>, fetcher: typeof fetch) {
  const { response, body } = await request(TOKEN, {
    method: "POST",
    body: new URLSearchParams({ client_id: credentials.clientId, client_secret: credentials.clientSecret, ...parameters }),
  }, fetcher);
  if (!response.ok || typeof body.access_token !== "string") {
    throw new GoogleHealthError(body.error === "invalid_grant" ? "access-ended" : response.status === 429 ? "rate-limited" : "unavailable");
  }
  return {
    accessToken: body.access_token,
    refreshToken: typeof body.refresh_token === "string" ? body.refresh_token : null,
    scopes: typeof body.scope === "string" ? body.scope.split(" ") : [],
  };
}

export const exchangeCode = (credentials: GoogleHealthCredentials, { code, verifier, redirectUri }: { code: string; verifier: string; redirectUri: string }, fetcher: typeof fetch = fetch) =>
  requestToken(credentials, { grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirectUri }, fetcher);

export const renewAccess = (credentials: GoogleHealthCredentials, refreshToken: string, fetcher: typeof fetch = fetch) =>
  requestToken(credentials, { grant_type: "refresh_token", refresh_token: refreshToken }, fetcher);

/** Withdraws the access at Google too. The stored copy is deleted either way, so a failure changes nothing here. */
export async function revokeAccess(refreshToken: string, fetcher: typeof fetch = fetch) {
  await request(REVOKE, { method: "POST", body: new URLSearchParams({ token: refreshToken }) }, fetcher).catch(() => null);
}

async function read(path: string, accessToken: string, fetcher: typeof fetch) {
  const { response, body } = await request(`${API}/${path}`, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } }, fetcher);
  if (response.ok) return body;
  const error = (body.error ?? {}) as { message?: unknown; details?: unknown };
  if (response.status === 400 && /ACCOUNT_NOT_LINKED|not linked/i.test(JSON.stringify(error))) throw new GoogleHealthError("not-linked");
  if (response.status === 401 || response.status === 403) throw new GoogleHealthError("access-ended");
  throw new GoogleHealthError(response.status === 429 ? "rate-limited" : "unavailable");
}

/** Fails with "not-linked" when the Google account never set up Google Health. */
export async function checkLinked(accessToken: string, fetcher: typeof fetch = fetch) {
  await read("identity", accessToken, fetcher);
}

/** Each type with the field its days are filtered by, and the largest page Google allows. */
const TYPES = {
  sleep: { path: "sleep", day: "sleep.interval.civil_end_time", pageSize: 25 },
  restingHeartRate: { path: "daily-resting-heart-rate", day: "daily_resting_heart_rate.date", pageSize: 10_000 },
  exercise: { path: "exercise", day: "exercise.interval.civil_start_time", pageSize: 25 },
  steps: { path: "steps", day: "steps.interval.civil_start_time", pageSize: 10_000 },
} as const;
export type GoogleHealthType = keyof typeof TYPES;

/** Hands over every reading from `start` up to but not including `before`, page by page because steps come minute by minute. */
export async function readPoints(
  type: GoogleHealthType,
  { start, before }: { start: string; before: string },
  accessToken: string,
  fetcher: typeof fetch,
  onPage: (points: unknown[]) => void,
) {
  const { path, day, pageSize } = TYPES[type];
  let pageToken = "";
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const body = await read(`dataTypes/${path}/dataPoints?${new URLSearchParams({
      filter: `${day} >= "${start}" AND ${day} < "${before}"`,
      pageSize: String(pageSize),
      ...(pageToken ? { pageToken } : {}),
    })}`, accessToken, fetcher);
    if (body.dataPoints !== undefined && !Array.isArray(body.dataPoints)) throw new GoogleHealthError("unavailable");
    onPage(body.dataPoints ?? []);
    if (typeof body.nextPageToken !== "string" || !body.nextPageToken) return;
    pageToken = body.nextPageToken;
  }
  throw new GoogleHealthError("unavailable");
}
