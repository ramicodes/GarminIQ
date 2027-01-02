import type { Prisma, PrismaClient } from "@prisma/client";
import { refreshAlerts } from "@/lib/alert-store";
import { addDays, dateFromKey, dateToKey, localDateKey } from "@/lib/dates";
import { HISTORY_DAYS, recentRangeStart, splitWindows, WINDOW_DAYS } from "@/lib/garmin/runner";
import { decryptGarminToken, encryptGarminToken } from "@/lib/garmin/token-crypto";
import { googleHealthCredentials, GoogleHealthError, readPoints, renewAccess, revokeAccess, type GoogleHealthCredentials } from "@/lib/google-health/api";
import { GOOGLE_HEALTH_ACTIVITY, HealthReadings, replacedActivities } from "@/lib/google-health/records";
import { applyRetention, retentionCutoff } from "@/lib/retention";

/** Longer than the longest function run, so a crashed run cannot block syncing for long. */
const LOCK_MS = 6 * 60_000;
/** Prisma cancels a transaction after 5 seconds, and every write is a round trip to the database. */
const WRITES_PER_TRANSACTION = 9;

/** Shown to the person; the status goes to the page that asked. */
export class HealthSyncError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "HealthSyncError";
  }
}

export interface HealthSyncOptions {
  now?: Date;
  fetcher?: typeof fetch;
  credentials?: GoogleHealthCredentials | null;
  /** Stop starting new history windows once this much time has passed. */
  budgetMs?: number;
  /** Look at the whole past year again, for history the phone uploaded after the first import. */
  again?: boolean;
}

export interface HealthSyncResult {
  metricsProcessed: number;
  activitiesProcessed: number;
  /** False while older days of the past year are still to come. */
  complete: boolean;
  /** Google Health holds readings, but none that Garmin recorded. */
  onlyOtherApps: boolean;
}

/** Connecting one source waits for the other, so that two requests at once cannot leave an account with both. */
export async function lockSources(transaction: Prisma.TransactionClient, userId: string) {
  await transaction.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
}

/** False when the account already uses Garmin. */
export function connectHealth(database: PrismaClient, userId: string, refreshToken: string, today: string) {
  return database.$transaction(async (transaction) => {
    await lockSources(transaction, userId);
    if (await sourceConflict(transaction, userId)) return false;
    await saveHealthConnection(transaction, userId, refreshToken, today);
    return true;
  });
}

export function saveHealthConnection(database: Prisma.TransactionClient, userId: string, refreshToken: string, today: string) {
  const credentials = { refreshTokenEncrypted: encryptGarminToken(refreshToken), connectedAt: new Date(), lastSyncError: null };
  return database.googleHealthConnection.upsert({
    where: { userId },
    // Connecting again keeps import progress.
    update: credentials,
    create: { userId, ...credentials, historyNextEnd: dateFromKey(addDays(today, -7)) },
  });
}

/** Why an account can't use Google Health, or null when it can. Both sources would store every workout twice. */
export async function sourceConflict(database: Prisma.TransactionClient, userId: string): Promise<"garmin" | "garmin-data" | null> {
  if (await database.garminConnection.findUnique({ where: { userId }, select: { id: true } })) return "garmin";
  const own = await database.activity.findFirst({
    where: { userId, NOT: { garminActivityId: { startsWith: GOOGLE_HEALTH_ACTIVITY } } },
    select: { id: true },
  });
  return own ? "garmin-data" : null;
}

/** The same question from the other side, before a Garmin key is added. */
export async function usesGoogleHealth(database: Prisma.TransactionClient, userId: string) {
  const [connection, activity] = await Promise.all([
    database.googleHealthConnection.findUnique({ where: { userId }, select: { id: true } }),
    database.activity.findFirst({ where: { userId, garminActivityId: { startsWith: GOOGLE_HEALTH_ACTIVITY } }, select: { id: true } }),
  ]);
  return Boolean(connection ?? activity);
}

/** Reads the stored access, so that it can be withdrawn at Google once the deletion here has succeeded. */
export async function withdrawalOf(database: PrismaClient, userId: string, fetcher: typeof fetch = fetch): Promise<() => Promise<void>> {
  const connection = await database.googleHealthConnection.findUnique({ where: { userId }, select: { refreshTokenEncrypted: true } });
  return async () => {
    if (!connection) return;
    let token: string;
    try {
      token = decryptGarminToken(connection.refreshTokenEncrypted);
    } catch {
      return;
    }
    await revokeAccess(token, fetcher);
  };
}

interface Session { connectionId: string; userId: string; accessToken: string; fetcher: typeof fetch }

/** Saves only while the connection exists, so a running import cannot restore data the person just deleted. */
async function saveWhileConnected(database: PrismaClient, { connectionId }: Session, writes: Prisma.PrismaPromise<unknown>[]) {
  const where = { id: connectionId };
  try {
    await database.$transaction([
      database.googleHealthConnection.update({ where, data: { lastAttemptAt: new Date() }, select: { id: true } }),
      ...writes,
    ]);
  } catch (error) {
    if (await database.googleHealthConnection.findUnique({ where, select: { id: true } })) throw error;
    throw new HealthSyncError("Google Health was disconnected during the sync.", 409);
  }
}

/** Imports one range of days. Everything is read before anything is saved, and repeating a range is safe. */
async function importWindow(database: PrismaClient, session: Session, start: string, end: string) {
  const { userId, accessToken, fetcher } = session;
  const readings = new HealthReadings();
  const range = { start, before: addDays(end, 1) };
  await Promise.all([
    readPoints("sleep", range, accessToken, fetcher, readings.addSleep),
    readPoints("restingHeartRate", range, accessToken, fetcher, readings.addRestingHeartRate),
    readPoints("exercise", range, accessToken, fetcher, readings.addExercise),
    readPoints("steps", range, accessToken, fetcher, readings.addSteps),
  ]);
  readings.finish();
  const activities = [...readings.activities.values()];
  // Days are the person's own, which can be up to 14 hours from UTC.
  const stored = await database.activity.findMany({
    where: {
      userId,
      garminActivityId: { startsWith: GOOGLE_HEALTH_ACTIVITY },
      startedAt: { gte: dateFromKey(addDays(start, -1)), lt: dateFromKey(addDays(end, 2)) },
    },
    select: { id: true, garminActivityId: true, startedAt: true, durationSeconds: true },
  });
  const writes: Prisma.PrismaPromise<unknown>[] = [...readings.days].map(([day, values]) => {
    const date = dateFromKey(day);
    return database.dailyMetric.upsert({
      where: { userId_date: { userId, date } }, create: { userId, date, ...values }, update: values,
    });
  });
  for (const activity of activities) {
    const { garminActivityId, ...values } = activity;
    writes.push(database.activity.upsert({
      where: { userId_garminActivityId: { userId, garminActivityId } }, create: { userId, garminActivityId, ...values }, update: values,
    }));
  }
  const replaced = replacedActivities(stored, activities);
  if (replaced.length) writes.push(database.activity.deleteMany({ where: { userId, id: { in: replaced } } }));
  for (let from = 0; from < writes.length; from += WRITES_PER_TRANSACTION) {
    await saveWhileConnected(database, session, writes.slice(from, from + WRITES_PER_TRANSACTION));
  }
  return { days: readings.days.size, activities: activities.length, seen: readings.seen, newest: [...readings.days.keys()].sort().at(-1) };
}

const STATUS = { "not-linked": 409, "access-ended": 409, "rate-limited": 429, unavailable: 502 } as const;
const readable = (error: unknown) =>
  error instanceof GoogleHealthError ? new HealthSyncError(error.message, STATUS[error.problem]) : error;

/** Re-reads recent days, then works back through the past year while time remains. One run per account at a time. */
export async function syncGoogleHealth(database: PrismaClient, userId: string, options: HealthSyncOptions = {}): Promise<HealthSyncResult> {
  const deadline = Date.now() + (options.budgetMs ?? 60_000);
  const credentials = options.credentials === undefined ? googleHealthCredentials() : options.credentials;
  if (!credentials || !process.env.GARMIN_TOKEN_ENCRYPTION_KEY) throw new HealthSyncError("Google Health is not set up on this site.", 503);
  const fetcher = options.fetcher ?? fetch;

  const lockedUntil = new Date(Date.now() + LOCK_MS);
  const lock = await database.googleHealthConnection.updateMany({
    where: { userId, OR: [{ syncLockedUntil: null }, { syncLockedUntil: { lt: new Date() } }] },
    data: { syncLockedUntil: lockedUntil, lastAttemptAt: new Date() },
  });
  const connection = await database.googleHealthConnection.findUnique({
    where: { userId },
    include: { user: { select: { timeZone: true, retentionDays: true } } },
  });
  if (!connection) throw new HealthSyncError("Connect Google Health in Settings before syncing.", 409);
  if (!lock.count) throw new HealthSyncError("A sync is already running. Try again in a few minutes.", 409);

  const held = { id: connection.id, syncLockedUntil: lockedUntil };
  const save = (data: Prisma.GoogleHealthConnectionUpdateManyMutationInput) => database.googleHealthConnection.updateMany({ where: { id: connection.id }, data });
  try {
    let refreshToken: string;
    try {
      refreshToken = decryptGarminToken(connection.refreshTokenEncrypted);
    } catch {
      throw new GoogleHealthError("access-ended");
    }
    const { accessToken } = await renewAccess(credentials, refreshToken, fetcher);
    const session = { connectionId: connection.id, userId, accessToken, fetcher };
    const today = localDateKey(options.now ?? new Date(), connection.user.timeZone);
    const cutoff = retentionCutoff(today, connection.user.retentionDays);
    const oldest = [addDays(today, -HISTORY_DAYS), ...(cutoff ? [cutoff] : [])].sort().at(-1)!;
    const total = { metricsProcessed: 0, activitiesProcessed: 0 };
    let seen = 0;
    const run = async (start: string, end: string) => {
      const part = await importWindow(database, session, start, end);
      total.metricsProcessed += part.days;
      total.activitiesProcessed += part.activities;
      seen += part.seen;
      if (part.newest && (!newestDay || part.newest > newestDay)) {
        newestDay = part.newest;
        await save({ syncedThrough: dateFromKey(newestDay) });
      }
    };

    let nextEnd = options.again ? addDays(today, -7) : connection.historyNextEnd ? dateToKey(connection.historyNextEnd) : null;
    // The phone uploads when it can, so days are read again until Garmin readings have arrived for a later one.
    let newestDay = connection.syncedThrough ? dateToKey(connection.syncedThrough) : null;
    const arrived = newestDay ?? (nextEnd && addDays(nextEnd, 1));
    const missedFrom = recentRangeStart(today, arrived);
    for (const window of splitWindows(missedFrom > oldest ? missedFrom : oldest, today)) {
      await run(window.start, window.end);
    }
    await save({ lastSyncAt: new Date(), lastSyncError: null, historyNextEnd: nextEnd ? dateFromKey(nextEnd) : null });

    let waiting = false;
    while (nextEnd && Date.now() < deadline) {
      if (nextEnd >= oldest) {
        const earliest: string = addDays(nextEnd, 1 - WINDOW_DAYS);
        const from: string = earliest > oldest ? earliest : oldest;
        try {
          await run(from, nextEnd);
        } catch (error) {
          // Recent days are in, and the next sync continues from here.
          if (!(error instanceof GoogleHealthError)) throw error;
          break;
        }
        nextEnd = from > oldest ? addDays(from, -1) : null;
      } else {
        nextEnd = null;
      }
      // A phone that has just been set up may still be uploading, so an empty year is looked at again next time.
      waiting = nextEnd === null && !total.metricsProcessed && !total.activitiesProcessed;
      if (waiting) {
        nextEnd = addDays(today, -7);
        await save({ historyNextEnd: dateFromKey(nextEnd), syncedThrough: null });
        break;
      }
      await save({ historyNextEnd: nextEnd ? dateFromKey(nextEnd) : null });
    }
    // The limit may have been set while this import was running.
    await applyRetention(database, userId, options.now);
    await checkAlerts(database, userId, options.now);
    return { ...total, complete: nextEnd === null || waiting, onlyOtherApps: seen > 0 && !total.metricsProcessed && !total.activitiesProcessed };
  } catch (error) {
    const shown = readable(error);
    await database.googleHealthConnection.updateMany({
      where: held,
      data: { lastSyncError: shown instanceof HealthSyncError ? shown.message : "The last sync failed unexpectedly." },
    });
    throw shown;
  } finally {
    await database.googleHealthConnection.updateMany({ where: held, data: { syncLockedUntil: null } });
  }
}

/** The readings are already saved, so a failed check is logged rather than failing the sync. */
async function checkAlerts(database: PrismaClient, userId: string, now?: Date) {
  try {
    await refreshAlerts(database, userId, now);
    // The data may have been deleted while the check ran.
    const reading = await database.dailyMetric.findFirst({ where: { userId }, select: { id: true } });
    if (!reading) await database.anomalyAlert.deleteMany({ where: { userId } });
  } catch (error) {
    console.error("Alert check failed.", error instanceof Error ? error.name : "UnknownError");
  }
}

/** Daily run for every account connected to Google Health, those waiting longest first. */
export async function runScheduledHealthSync(database: PrismaClient, options: HealthSyncOptions = {}) {
  const summary = { accounts: 0, synced: 0, failed: 0, skipped: 0 };
  if (!(options.credentials === undefined ? googleHealthCredentials() : options.credentials)) return summary;
  const deadline = Date.now() + (options.budgetMs ?? 90_000);
  const connections = await database.googleHealthConnection.findMany({
    orderBy: { lastAttemptAt: { sort: "asc", nulls: "first" } },
    select: { userId: true },
  });
  summary.accounts = connections.length;
  for (const { userId } of connections) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      summary.skipped += 1;
      continue;
    }
    try {
      // One long import must not use up everyone else's time.
      await syncGoogleHealth(database, userId, { ...options, budgetMs: Math.min(remaining, 20_000) });
      summary.synced += 1;
    } catch (error) {
      summary.failed += 1;
      console.error("Scheduled Google Health sync failed.", error instanceof HealthSyncError ? error.message : "UnexpectedError");
    }
  }
  return summary;
}
