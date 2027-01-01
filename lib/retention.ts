import type { Prisma, PrismaClient } from "@prisma/client";
import { addDays, dateFromKey, dateToKey, localDateKey } from "@/lib/dates";

/** Limits a user can choose. No limit is stored as null and keeps everything until the user deletes it. */
export const RETENTION_DAYS = [90, 180, 365] as const;
export type RetentionDays = (typeof RETENTION_DAYS)[number] | null;

export function isRetentionDays(value: unknown): value is RetentionDays {
  return value === null || RETENTION_DAYS.some((days) => days === value);
}

/** Oldest day kept, or null without a limit. Any value that is not an offered limit deletes nothing. */
export function retentionCutoff(today: string, retentionDays: number | null): string | null {
  return retentionDays !== null && isRetentionDays(retentionDays) ? addDays(today, 1 - retentionDays) : null;
}

/** First instant of a calendar day in a time zone. */
export function startOfDay(day: string, timeZone: string): Date {
  let low = dateFromKey(day).getTime() - 86_400_000;
  let high = low + 2 * 86_400_000;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (localDateKey(new Date(middle), timeZone) < day) low = middle;
    else high = middle;
  }
  return new Date(high);
}

export interface ExpiredData {
  days: number;
  activities: number;
}

type Database = PrismaClient | Prisma.TransactionClient;

const expiredActivities = (userId: string, cutoff: string, timeZone: string) =>
  ({ userId, startedAt: { lt: startOfDay(cutoff, timeZone) } });

async function deleteExpired(transaction: Prisma.TransactionClient, userId: string, cutoff: string, timeZone: string): Promise<ExpiredData> {
  const date = { lt: dateFromKey(cutoff) };
  const where = expiredActivities(userId, cutoff, timeZone);
  // Garmin's activity rows go with the activity they describe.
  await transaction.$executeRaw`
    DELETE FROM "garmin_records" AS record USING "activities" AS activity
    WHERE record."userId" = ${userId} AND record."source" = 'activities'
      AND activity."userId" = record."userId" AND activity."garminActivityId" = record."recordKey"
      AND activity."startedAt" < ${where.startedAt.lt}`;
  // Rows the app could not read as an activity have only Garmin's own date.
  await transaction.$executeRaw`
    DELETE FROM "garmin_records" AS record
    WHERE record."userId" = ${userId} AND record."source" = 'activities'
      AND left(coalesce(record."payload"->>'startTimeLocal', record."payload"->>'startTimeGMT'), 10) < ${cutoff}
      AND NOT EXISTS (
        SELECT 1 FROM "activities" AS activity
        WHERE activity."userId" = record."userId" AND activity."garminActivityId" = record."recordKey"
      )`;
  await transaction.garminRecord.deleteMany({ where: { userId, source: { not: "activities" }, recordKey: { lt: cutoff } } });
  const activities = await transaction.activity.deleteMany({ where });
  const days = await transaction.dailyMetric.deleteMany({ where: { userId, date } });
  await transaction.anomalyAlert.deleteMany({ where: { userId, date } });
  await transaction.garminSyncGap.deleteMany({ where: { userId, date } });
  // Answers quote readings, so a conversation left untouched for that long goes as well.
  await transaction.assistantConversation.deleteMany({ where: { userId, updatedAt: { lt: where.startedAt.lt } } });
  return { days: days.count, activities: activities.count };
}

/** Prisma cancels a transaction after 5 seconds by default, which deleting years of data could exceed. */
export const LONG_TRANSACTION = { maxWait: 10_000, timeout: 60_000 };

/** Deletes what the account's own limit no longer covers. Without a limit it does nothing. */
export async function applyRetention(database: PrismaClient, userId: string, now = new Date()): Promise<ExpiredData> {
  const user = await database.user.findUnique({ where: { id: userId }, select: { timeZone: true, retentionDays: true } });
  const cutoff = user && retentionCutoff(localDateKey(now, user.timeZone), user.retentionDays);
  if (!cutoff) return { days: 0, activities: 0 };
  return database.$transaction(async (transaction) => {
    // Read again under a lock, so lifting the limit at the same moment is respected.
    const [current] = await transaction.$queryRaw<Array<{ retentionDays: number | null }>>`
      SELECT "retentionDays" FROM "users" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
    if (current?.retentionDays !== user.retentionDays) return { days: 0, activities: 0 };
    return deleteExpired(transaction, userId, cutoff, user.timeZone);
  }, LONG_TRANSACTION);
}

async function countExpired(database: Database, userId: string, cutoff: string, timeZone: string): Promise<ExpiredData> {
  const [days, activities] = await Promise.all([
    database.dailyMetric.count({ where: { userId, date: { lt: dateFromKey(cutoff) } } }),
    database.activity.count({ where: expiredActivities(userId, cutoff, timeZone) }),
  ]);
  return { days, activities };
}

export type RetentionChange =
  | { saved: true; deleted: ExpiredData }
  | { saved: false; cutoff: string; wouldDelete: ExpiredData };

/** Saves the limit and applies it at once. If that deletes anything, nothing changes until it is confirmed. */
export async function changeRetention(
  database: PrismaClient,
  userId: string,
  retentionDays: RetentionDays,
  confirmed: boolean,
  now = new Date(),
): Promise<RetentionChange> {
  const { timeZone } = await database.user.findUniqueOrThrow({ where: { id: userId }, select: { timeZone: true } });
  const cutoff = retentionCutoff(localDateKey(now, timeZone), retentionDays);
  if (cutoff && !confirmed) {
    const wouldDelete = await countExpired(database, userId, cutoff, timeZone);
    if (wouldDelete.days || wouldDelete.activities) return { saved: false, cutoff, wouldDelete };
  }
  const deleted = await database.$transaction(async (transaction) => {
    await transaction.user.update({ where: { id: userId }, data: { retentionDays }, select: { id: true } });
    if (!cutoff) return { days: 0, activities: 0 };
    const connection = await transaction.garminConnection.findUnique({
      where: { userId },
      select: { historyStart: true, historyNextEnd: true },
    });
    if (connection?.historyStart && dateToKey(connection.historyStart) < cutoff) {
      // Older history is no longer stored, so it must not be shown as imported if the limit is lifted later.
      const finished = connection.historyNextEnd && dateToKey(connection.historyNextEnd) < cutoff;
      await transaction.garminConnection.update({
        where: { userId },
        data: { historyStart: dateFromKey(cutoff), ...(finished ? { historyNextEnd: null } : {}) },
        select: { id: true },
      });
    }
    return deleteExpired(transaction, userId, cutoff, timeZone);
  }, LONG_TRANSACTION);
  return { saved: true, deleted };
}

/** Daily run: applies each account's own limit. */
export async function runScheduledRetention(database: PrismaClient, now = new Date()) {
  const users = await database.user.findMany({ where: { retentionDays: { not: null } }, select: { id: true } });
  const summary = { accounts: users.length, failed: 0 };
  for (const { id } of users) {
    try {
      await applyRetention(database, id, now);
    } catch (error) {
      summary.failed += 1;
      console.error("Scheduled data retention failed.", error instanceof Error ? error.name : "UnknownError");
    }
  }
  return summary;
}
