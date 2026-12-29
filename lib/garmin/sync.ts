import { DEFAULT_TIME_ZONE, localDateKey } from "@/lib/dates";

const GARMIN_API_BASE_URL = "https://personal.connectapi.garmin.com";
const REQUEST_TIMEOUT_MS = 20_000;
const ACTIVITY_PAGE_SIZE = 20;
const MAX_ACTIVITY_PAGES = 25;

type JsonRecord = Record<string, unknown>;
type MetricKey =
  | "restingHeartRateBpm"
  | "hrvMs"
  | "sleepScore"
  | "sleepDurationMin"
  | "steps"
  | "activeCalories"
  | "stressAvg"
  | "bodyBattery"
  | "spo2Avg";
type MetricPatch = Partial<Record<MetricKey, number>>;

export const SYNC_ENDPOINTS = ["daily summaries", "sleep", "HRV", "activities"] as const;
export type GarminSyncEndpoint = (typeof SYNC_ENDPOINTS)[number];

export class GarminSyncError extends Error {
  constructor(
    message: string,
    readonly status = 502,
    /** Garmin refused the request itself, as it may for dates it does not serve. */
    readonly refused = false,
  ) {
    super(message);
    this.name = "GarminSyncError";
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function roundedNumber(value: unknown): number | null {
  const parsed = finiteNumber(value);
  return parsed === undefined ? null : Math.round(parsed);
}

function calendarDate(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

/** Garmin GMT timestamps may omit the offset; without this they would be read in server time. */
function gmtInstant(value: string): Date {
  const normalized = value.trim().replace(" ", "T");
  return new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`);
}

function inRange(date: string, startDate: string, endDate: string) {
  return date >= startDate && date <= endDate;
}

function addMetric(
  metrics: Map<string, MetricPatch>,
  dateValue: unknown,
  fields: Array<[MetricKey, unknown]>,
  startDate: string,
  endDate: string,
) {
  const date = calendarDate(dateValue);
  if (!date || !inRange(date, startDate, endDate)) return;

  const patch = metrics.get(date) ?? {};
  for (const [key, rawValue] of fields) {
    const value = finiteNumber(rawValue);
    if (value !== undefined && (key !== "spo2Avg" || patch.spo2Avg === undefined)) {
      patch[key] = value;
    }
  }
  if (Object.keys(patch).length) metrics.set(date, patch);
}

function requireArray(value: unknown, endpoint: string): unknown[] {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw new GarminSyncError(`Garmin returned an unexpected ${endpoint} response.`);
  }
  return value;
}

function readArrayField(value: unknown, field: string, endpoint: string): unknown[] {
  if (value == null) return [];
  if (!isRecord(value) || !Array.isArray(value[field])) {
    throw new GarminSyncError(`Garmin returned an unexpected ${endpoint} response.`);
  }
  return value[field];
}

export function mapGarminSyncResponses(
  dailySummaries: unknown,
  sleepSummaries: unknown,
  hrvSummaries: unknown,
  activitiesResponse: unknown,
  startDate: string,
  endDate: string,
  timeZone = DEFAULT_TIME_ZONE,
) {
  const dailyRows = readArrayField(dailySummaries, "data", "daily summaries");
  const hrvRows = readArrayField(hrvSummaries, "hrvSummaries", "HRV");

  const metrics = new Map<string, MetricPatch>();
  for (const row of dailyRows) {
    if (!isRecord(row)) continue;
    const movement = isRecord(row.movement) ? row.movement : {};
    const calories = isRecord(row.calories) ? row.calories : {};
    const heartRate = isRecord(row.heartRate) ? row.heartRate : {};
    const stress = isRecord(row.stress) ? row.stress : {};
    const bodyBattery = isRecord(row.bodyBattery) ? row.bodyBattery : {};
    const pulseOx = isRecord(row.pulseOx) ? row.pulseOx : {};
    const steps = isRecord(movement.steps) ? movement.steps.value : undefined;
    addMetric(metrics, row.calendarDate, [
      ["steps", steps],
      ["activeCalories", calories.burnedActive],
      ["restingHeartRateBpm", heartRate.restingValue],
      ["stressAvg", stress.avgLevel],
      ["bodyBattery", bodyBattery.latestValue],
      ["spo2Avg", pulseOx.avgValue],
    ], startDate, endDate);
  }

  for (const row of requireArray(sleepSummaries, "sleep")) {
    if (!isRecord(row)) continue;
    const scores = isRecord(row.sleepScores) ? row.sleepScores : {};
    const overall = isRecord(scores.overall) ? scores.overall : {};
    const sleepSeconds = finiteNumber(row.sleepTimeSeconds);
    addMetric(metrics, row.calendarDate, [
      ["sleepScore", overall.value],
      ["sleepDurationMin", sleepSeconds === undefined ? undefined : Math.round(sleepSeconds / 60)],
      ["spo2Avg", row.averageSpO2Value],
    ], startDate, endDate);
  }

  for (const row of hrvRows) {
    if (!isRecord(row)) continue;
    addMetric(metrics, row.calendarDate, [["hrvMs", row.lastNightAvg]], startDate, endDate);
  }

  const activities: Array<{
    garminActivityId: string;
    activityType: string;
    startedAt: Date;
    durationSeconds: number;
    distanceMeters: number | null;
    calories: number | null;
    averageHeartRateBpm: number | null;
    maxHeartRateBpm: number | null;
    aerobicTrainingEffect: number | null;
    elevationGainMeters: number | null;
  }> = [];
  for (const row of requireArray(activitiesResponse, "activities")) {
    if (!isRecord(row)) continue;
    const id = row.activityId;
    const startedAt = typeof row.startTimeGMT === "string"
      ? gmtInstant(row.startTimeGMT)
      : typeof row.startTimeLocal === "string" ? new Date(row.startTimeLocal) : null;
    const duration = finiteNumber(row.duration);
    const localDate = typeof row.startTimeLocal === "string"
      ? calendarDate(row.startTimeLocal.slice(0, 10))
      : undefined;
    const activityDate = localDate ?? (
      startedAt && Number.isFinite(startedAt.getTime())
        ? localDateKey(startedAt, timeZone)
        : undefined
    );
    const activityType = isRecord(row.activityType) ? row.activityType.typeKey : undefined;
    if (
      (typeof id !== "number" && typeof id !== "string") ||
      (typeof id === "number" && !Number.isSafeInteger(id)) ||
      !/^\d+$/.test(String(id)) ||
      !startedAt ||
      !Number.isFinite(startedAt.getTime()) ||
      !activityDate ||
      !inRange(activityDate, startDate, endDate) ||
      duration === undefined ||
      duration <= 0 ||
      typeof activityType !== "string" ||
      !activityType.trim()
    ) {
      continue;
    }

    const displayType = activityType
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
    activities.push({
      garminActivityId: String(id),
      activityType: displayType,
      startedAt,
      durationSeconds: Math.round(duration),
      distanceMeters: finiteNumber(row.distance) ?? null,
      calories: roundedNumber(row.calories),
      averageHeartRateBpm: roundedNumber(row.averageHR),
      maxHeartRateBpm: roundedNumber(row.maxHR),
      aerobicTrainingEffect: finiteNumber(row.aerobicTrainingEffect) ?? null,
      elevationGainMeters: finiteNumber(row.elevationGain) ?? null,
    });
  }

  return {
    metrics: [...metrics].map(([date, values]) => ({ date, values })),
    activities,
  };
}

async function getGarminJson(
  path: string,
  accessToken: string,
  fetcher: typeof fetch,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(`${GARMIN_API_BASE_URL}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new GarminSyncError("Garmin could not be reached. Try again later.");
  }

  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) {
      throw new GarminSyncError("Garmin denied access. Reconnect Garmin in Settings and try again.", 409);
    }
    if (response.status === 429) {
      throw new GarminSyncError("Garmin rate-limited the sync. Wait before trying again.", 429);
    }
    throw new GarminSyncError(`Garmin could not return recent data (HTTP ${response.status}).`, 502, [400, 404, 422].includes(response.status));
  }

  try {
    const body = await response.text();
    // An empty reply means there is nothing for these dates, not that the request failed.
    return body.trim() ? JSON.parse(body) as unknown : null;
  } catch {
    throw new GarminSyncError("Garmin returned an invalid data response.");
  }
}

async function getAllActivities(loadPage: (offset: number) => Promise<unknown>): Promise<unknown[]> {
  const activities: unknown[] = [];
  for (let page = 0; page < MAX_ACTIVITY_PAGES; page += 1) {
    const rows = requireArray(await loadPage(page * ACTIVITY_PAGE_SIZE), "activities");
    activities.push(...rows);
    if (rows.length < ACTIVITY_PAGE_SIZE) return activities;
  }
  // Reporting a failure is safer than silently keeping only part of the list.
  throw new GarminSyncError("Garmin returned more activities than expected.");
}

export async function fetchGarminSyncResponses(
  accessToken: string,
  startDate: string,
  endDate: string,
  fetcher: typeof fetch = fetch,
) {
  const encodedStart = encodeURIComponent(startDate);
  const encodedEnd = encodeURIComponent(endDate);
  const load = (path: string) => getGarminJson(path, accessToken, fetcher);
  const requests: Array<{ name: GarminSyncEndpoint; load: () => Promise<unknown> }> = [
    { name: "daily summaries", load: () => load(`/usersummary-service/v2/dailysummaries?startDate=${encodedStart}&endDate=${encodedEnd}`) },
    { name: "sleep", load: () => load(`/sleep-service/sleep/dailySleepSummariesByDate?startDate=${encodedStart}&endDate=${encodedEnd}`) },
    { name: "HRV", load: () => load(`/hrv-service/hrv/daily/${encodedStart}/${encodedEnd}`) },
    {
      name: "activities",
      load: () => getAllActivities((offset) => load(
        `/activitylist-service/activities/search/activities?start=${offset}&limit=${ACTIVITY_PAGE_SIZE}&startDate=${encodedStart}&endDate=${encodedEnd}`,
      )),
    },
  ];
  const responses = await Promise.all(
    requests.map(async ({ name, load: request }) => {
      try {
        return { name, value: await request() } as const;
      } catch (error) {
        return { name, error: error instanceof GarminSyncError ? error : new GarminSyncError("Garmin sync failed.") } as const;
      }
    }),
  );
  const warnings = responses.filter((response) => "error" in response).map((response) => response.name);
  if (warnings.length === requests.length) {
    const errors = responses.flatMap((response) => ("error" in response && response.error ? [response.error] : []));
    // A refusal only counts as one when every source agrees; otherwise report the real failure.
    throw errors.find((error) => !error.refused) ?? errors[0];
  }

  const payload = (name: GarminSyncEndpoint, fallback: unknown) => {
    const response = responses.find((item) => item.name === name);
    return response && "value" in response ? response.value : fallback;
  };
  return {
    dailySummaries: payload("daily summaries", { data: [] }),
    sleepSummaries: payload("sleep", []),
    hrvSummaries: payload("HRV", { hrvSummaries: [] }),
    activities: payload("activities", []),
    warnings,
    refused: responses.filter((response) => "error" in response && response.error?.refused).map((response) => response.name),
    rateLimited: responses.some((response) => "error" in response && response.error?.status === 429),
  };
}
