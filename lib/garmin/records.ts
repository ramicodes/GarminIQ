import type { Prisma, PrismaClient } from "@prisma/client";
import type { GarminSyncEndpoint } from "@/lib/garmin/sync";

export interface GarminRecord {
  source: GarminSyncEndpoint;
  /** Calendar day, or the activity id for activities. */
  recordKey: string;
  payload: Prisma.JsonObject;
}

interface GarminResponses {
  dailySummaries: unknown;
  sleepSummaries: unknown;
  hrvSummaries: unknown;
  activities: unknown;
}

const isObject = (value: unknown): value is Prisma.JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function rows(value: unknown, field?: string): Prisma.JsonObject[] {
  const list = field && isObject(value) ? value[field] : value;
  return Array.isArray(list) ? list.filter(isObject) : [];
}

/** Garmin's own rows, complete, including the fields GarminIQ does not show yet. */
export function collectGarminRecords(responses: GarminResponses, start: string, end: string): GarminRecord[] {
  const byDay = (source: GarminSyncEndpoint, list: Prisma.JsonObject[]) => list.flatMap((payload) => {
    const day = payload.calendarDate;
    return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= start && day <= end
      ? [{ source, recordKey: day, payload }]
      : [];
  });
  const records = [
    ...byDay("daily summaries", rows(responses.dailySummaries, "data")),
    ...byDay("sleep", rows(responses.sleepSummaries)),
    ...byDay("HRV", rows(responses.hrvSummaries, "hrvSummaries")),
    ...rows(responses.activities).flatMap((payload) => {
      const id = String(payload.activityId ?? "");
      return /^\d+$/.test(id) ? [{ source: "activities" as const, recordKey: id, payload }] : [];
    }),
  ];
  return [...new Map(records.map((record) => [`${record.source}/${record.recordKey}`, record])).values()];
}

/** Newer values win, but a value Garmin no longer sends never erases a stored one. */
export function mergePayload(stored: Prisma.JsonValue | undefined, incoming: Prisma.JsonObject): Prisma.JsonObject {
  if (!isObject(stored)) return incoming;
  const merged: Prisma.JsonObject = { ...stored };
  for (const [key, value] of Object.entries(incoming)) {
    if (value === null || value === undefined) {
      if (!(key in merged)) merged[key] = null;
    } else if (Array.isArray(value) && !value.length && Array.isArray(merged[key])) {
      continue;
    } else {
      merged[key] = isObject(value) ? mergePayload(merged[key], value) : value;
    }
  }
  return merged;
}

/** Key order is ignored because PostgreSQL does not keep it. */
function sameJson(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => sameJson(item, b[index]));
  }
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => key in b && sameJson(a[key], b[key]));
  }
  return a === b;
}

/** Database writes that keep these records, skipping the ones already stored unchanged. */
export async function recordWrites(
  database: PrismaClient,
  userId: string,
  records: GarminRecord[],
): Promise<Prisma.PrismaPromise<unknown>[]> {
  if (!records.length) return [];
  const existing = await database.garminRecord.findMany({
    where: { userId, recordKey: { in: [...new Set(records.map((record) => record.recordKey))] } },
    select: { id: true, source: true, recordKey: true, payload: true },
  });
  const stored = new Map(existing.map((record) => [`${record.source}/${record.recordKey}`, record]));
  const added: Prisma.GarminRecordCreateManyInput[] = [];
  const writes: Prisma.PrismaPromise<unknown>[] = [];
  for (const { source, recordKey, payload } of records) {
    const current = stored.get(`${source}/${recordKey}`);
    if (!current) {
      added.push({ userId, source, recordKey, payload });
      continue;
    }
    const merged = mergePayload(current.payload, payload);
    if (!sameJson(current.payload, merged)) {
      writes.push(database.garminRecord.update({ where: { id: current.id }, data: { payload: merged } }));
    }
  }
  if (added.length) writes.push(database.garminRecord.createMany({ data: added, skipDuplicates: true }));
  return writes;
}
