import type { Prisma, PrismaClient } from "@prisma/client";
import { refreshAlerts } from "@/lib/alert-store";
import { addDays, dateFromKey, dateToKey, localDateKey } from "@/lib/dates";
import { exchangeGarminPersonalApiKey, GarminPersonalApiError } from "@/lib/garmin/personal-api";
import { applyRetention, retentionCutoff } from "@/lib/retention";
import {
  fetchGarminSyncResponses,
  GarminSyncError,
  mapGarminSyncResponses,
  SYNC_ENDPOINTS,
  type GarminSyncEndpoint,
} from "@/lib/garmin/sync";
import { collectGarminRecords, recordWrites } from "@/lib/garmin/records";
import { decryptGarminToken, encryptGarminToken } from "@/lib/garmin/token-crypto";

/** Garmin's shortest documented range limit among these endpoints is 28 days. */
export const WINDOW_DAYS = 28;
export const HISTORY_DAYS = 365;
/** A full import works back towards this day and normally stops well before it. */
export const FULL_HISTORY_FLOOR = "2005-01-01";
/** A full import ends after this long without readings, so a long break does not end it early. */
const EMPTY_DAYS_BEFORE_STOP = 730;
const RECENT_DAYS = 7;
/** Community clients report 100 requests a minute; each range needs at least four. */
const HISTORY_PAUSE_MS = 3_000;
const TOKEN_MARGIN_MS = 5 * 60_000;
/** Longer than the longest function run, so a crashed run cannot block syncing for long. */
const LOCK_MS = 6 * 60_000;
const MAX_GAP_ATTEMPTS = 5;
const GAP_WINDOWS_PER_RUN = 2;
/** Prisma cancels a transaction after 5 seconds, and every write is a round trip to the database. One more checks the connection. */
const WRITES_PER_TRANSACTION = 9;

export interface SyncOptions {
  now?: Date;
  fetcher?: typeof fetch;
  pauseMs?: number;
  /** Stop starting new windows once this much time has passed. */
  budgetMs?: number;
}

export interface GarminSyncResult {
  metricsProcessed: number;
  activitiesProcessed: number;
  warnings: GarminSyncEndpoint[];
}

export interface HistoryResult extends GarminSyncResult {
  complete: boolean;
  nextEnd: string | null;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Day ranges covering start..end in order, none longer than the API accepts. */
export function splitWindows(start: string, end: string) {
  const windows: Array<{ start: string; end: string }> = [];
  for (let from = start; from <= end; from = addDays(from, WINDOW_DAYS)) {
    const to = addDays(from, WINDOW_DAYS - 1);
    windows.push({ start: from, end: to < end ? to : end });
  }
  return windows;
}

/** Recent days are always re-read; a longer absence extends back to the last synced day. */
export function recentRangeStart(today: string, syncedThrough: string | null) {
  const recent = addDays(today, 1 - RECENT_DAYS);
  if (!syncedThrough || syncedThrough >= recent) return recent;
  return syncedThrough;
}

/** Initial progress for a new connection: the first sync and the history import meet without a gap. */
export function initialSyncState(today: string) {
  const historyEnd = dateFromKey(addDays(today, -RECENT_DAYS));
  return {
    syncedThrough: historyEnd,
    historyStart: dateFromKey(addDays(today, 1 - HISTORY_DAYS)),
    historyNextEnd: historyEnd,
  };
}

async function loadConnection(database: PrismaClient, userId: string) {
  const connection = await database.garminConnection.findUnique({
    where: { userId },
    include: { user: { select: { timeZone: true, retentionDays: true } } },
  });
  if (!connection) throw new GarminSyncError("Connect Garmin in Settings before syncing.", 409);
  return connection;
}
type Connection = Awaited<ReturnType<typeof loadConnection>>;

function decryptOrThrow(value: string) {
  try {
    return decryptGarminToken(value);
  } catch {
    throw new GarminSyncError("The stored Garmin connection could not be decrypted. Reconnect in Settings.", 409);
  }
}

class Session {
  private token: string | null = null;

  constructor(
    private readonly database: PrismaClient,
    private readonly connection: Connection,
    readonly userId: string,
    readonly options: Required<Pick<SyncOptions, "fetcher" | "pauseMs">>,
  ) {
    const { accessTokenEncrypted, accessTokenExpiresAt } = connection;
    if (!accessTokenExpiresAt || accessTokenExpiresAt.getTime() > Date.now() + TOKEN_MARGIN_MS) {
      this.token = decryptOrThrow(accessTokenEncrypted);
    }
  }

  get timeZone() {
    return this.connection.user.timeZone;
  }

  get connectionId() {
    return this.connection.id;
  }

  private async renewToken() {
    if (!this.connection.apiKeyEncrypted) {
      throw new GarminSyncError("Garmin access has expired. Add your API key again in Settings.", 409);
    }
    const apiKey = decryptOrThrow(this.connection.apiKeyEncrypted);
    let renewed;
    try {
      renewed = await exchangeGarminPersonalApiKey(apiKey, this.options.fetcher);
    } catch (error) {
      if (error instanceof GarminPersonalApiError && (error.status === 401 || error.status === 403)) {
        throw new GarminSyncError("Garmin no longer accepts your API key. Add a new one in Settings.", 409);
      }
      if (error instanceof GarminPersonalApiError) {
        throw new GarminSyncError(error.message, error.status === 429 ? 429 : 502);
      }
      throw error;
    }
    // Matching the key avoids overwriting a connection that was replaced during this run.
    await this.database.garminConnection.updateMany({
      where: { userId: this.userId, apiKeyEncrypted: this.connection.apiKeyEncrypted },
      data: {
        accessTokenEncrypted: encryptGarminToken(renewed.accessToken),
        accessTokenExpiresAt: renewed.expiresAt,
      },
    });
    this.token = renewed.accessToken;
    return renewed.accessToken;
  }

  async fetchWindow(start: string, end: string) {
    const reused = this.token !== null;
    const token = this.token ?? await this.renewToken();
    try {
      return await fetchGarminSyncResponses(token, start, end, this.options.fetcher);
    } catch (error) {
      if (!reused || !this.connection.apiKeyEncrypted || !(error instanceof GarminSyncError) || error.status !== 409) {
        throw error;
      }
      return fetchGarminSyncResponses(await this.renewToken(), start, end, this.options.fetcher);
    }
  }
}

const hasReading = (values: object) => Object.values(values).some((value) => value > 0);

/**
 * Saves imported data only while the connection it came through exists, so a running import cannot restore data the
 * user just deleted. Every transaction that stores imported data must go through here.
 */
async function saveWhileConnected(database: PrismaClient, session: Session, writes: Prisma.PrismaPromise<unknown>[]) {
  const where = { id: session.connectionId };
  try {
    await database.$transaction([
      database.garminConnection.update({ where, data: { lastAttemptAt: new Date() }, select: { id: true } }),
      ...writes,
    ]);
  } catch (error) {
    if (await database.garminConnection.findUnique({ where, select: { id: true } })) throw error;
    throw new GarminSyncError("Garmin was disconnected during the sync.", 409);
  }
}

/**
 * Imports one range. Failed sources are recorded as gaps; successful ones clear theirs.
 * `past` ranges ignore days on which Garmin reports only zeros: they hold no readings and must not replace stored ones.
 * `mayBeRefused` ranges may predate what Garmin serves, so a refused source is not a gap to retry.
 */
async function importWindow(
  database: PrismaClient,
  session: Session,
  start: string,
  end: string,
  { past = false, mayBeRefused = false } = {},
): Promise<GarminSyncResult> {
  const { userId, timeZone } = session;
  const fetched = await session.fetchWindow(start, end);
  const mapped = mapGarminSyncResponses(
    fetched.dailySummaries,
    fetched.sleepSummaries,
    fetched.hrvSummaries,
    fetched.activities,
    start,
    end,
    timeZone,
  );

  const metrics = past ? mapped.metrics.filter(({ values }) => hasReading(values)) : mapped.metrics;
  const daysKept = new Set(metrics.map(({ date }) => date));
  const records = collectGarminRecords(fetched, start, end)
    .filter((record) => !past || record.source === "activities" || daysKept.has(record.recordKey));
  const warnings = mayBeRefused ? fetched.warnings.filter((source) => !fetched.refused.includes(source)) : fetched.warnings;

  const writes: Prisma.PrismaPromise<unknown>[] = metrics.map(({ date, values }) => {
    const metricDate = dateFromKey(date);
    return database.dailyMetric.upsert({
      where: { userId_date: { userId, date: metricDate } },
      create: { userId, date: metricDate, ...values },
      update: values,
    });
  });
  for (const activity of mapped.activities) {
    // Values Garmin omits keep what was stored before.
    const update = Object.fromEntries(
      Object.entries(activity).filter(([key, value]) => key !== "garminActivityId" && value !== null),
    ) as Prisma.ActivityUncheckedUpdateInput;
    writes.push(database.activity.upsert({
      where: { userId_garminActivityId: { userId, garminActivityId: activity.garminActivityId } },
      create: { userId, ...activity },
      update,
    }));
  }

  writes.push(...await recordWrites(database, userId, records));

  const range = { gte: dateFromKey(start), lte: dateFromKey(end) };
  const succeeded = SYNC_ENDPOINTS.filter((source) => !fetched.warnings.includes(source));
  const gapWrites: Prisma.PrismaPromise<unknown>[] = [
    database.garminSyncGap.deleteMany({ where: { userId, date: range, source: { in: succeeded } } }),
  ];
  if (warnings.length && !fetched.rateLimited) {
    const dates: string[] = [];
    for (let date = start; date <= end; date = addDays(date, 1)) dates.push(date);
    gapWrites.push(
      database.garminSyncGap.createMany({
        data: warnings.flatMap((source) => dates.map((date) => ({ userId, date: dateFromKey(date), source }))),
        skipDuplicates: true,
      }),
      database.garminSyncGap.updateMany({
        where: { userId, date: range, source: { in: warnings } },
        data: { attempts: { increment: 1 } },
      }),
    );
  }
  // Each write can safely be repeated, so a range that fails partway is simply read again. Gaps change only once its data is in.
  for (let from = 0; from < writes.length; from += WRITES_PER_TRANSACTION) {
    await saveWhileConnected(database, session, writes.slice(from, from + WRITES_PER_TRANSACTION));
  }
  await saveWhileConnected(database, session, gapWrites);

  if (fetched.rateLimited) {
    // What arrived is saved, but progress is not advanced, so this range is read again.
    throw new GarminSyncError("Garmin rate-limited the sync. Wait before trying again.", 429);
  }
  return {
    metricsProcessed: metrics.length,
    activitiesProcessed: mapped.activities.length,
    warnings,
  };
}

function addResult(total: GarminSyncResult, part: GarminSyncResult) {
  total.metricsProcessed += part.metricsProcessed;
  total.activitiesProcessed += part.activitiesProcessed;
  total.warnings = [...new Set([...total.warnings, ...part.warnings])];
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

/** Allows one run per account at a time and records its outcome. */
async function withSyncLock<T>(
  database: PrismaClient,
  userId: string,
  options: SyncOptions,
  run: (session: Session, connection: Connection) => Promise<T>,
  pastOnly = false,
): Promise<T> {
  if (!process.env.GARMIN_TOKEN_ENCRYPTION_KEY) {
    throw new GarminSyncError("Garmin token encryption is not configured on this server.", 503);
  }
  const lockedUntil = new Date(Date.now() + LOCK_MS);
  const lock = await database.garminConnection.updateMany({
    where: { userId, OR: [{ syncLockedUntil: null }, { syncLockedUntil: { lt: new Date() } }] },
    data: { syncLockedUntil: lockedUntil, lastAttemptAt: new Date() },
  });
  if (!lock.count) {
    await loadConnection(database, userId);
    throw new GarminSyncError("A Garmin sync is already running. Try again in a few minutes.", 409);
  }

  const held = { userId, syncLockedUntil: lockedUntil };
  try {
    const connection = await loadConnection(database, userId);
    const session = new Session(database, connection, userId, {
      fetcher: options.fetcher ?? fetch,
      pauseMs: options.pauseMs ?? 500,
    });
    const result = await run(session, connection);
    await database.garminConnection.updateMany({ where: held, data: { lastSyncError: null } });
    return result;
  } catch (error) {
    // An old range that keeps failing is retried, but only a lost connection should raise the dashboard notice.
    const quiet = pastOnly && error instanceof GarminSyncError && error.status !== 409;
    if (!quiet) await database.garminConnection.updateMany({
      where: held,
      data: { lastSyncError: error instanceof GarminSyncError ? error.message : "The last sync failed unexpectedly." },
    });
    throw error;
  } finally {
    await database.garminConnection.updateMany({ where: held, data: { syncLockedUntil: null } });
  }
}

/** Re-reads recent days, catches up after an absence, then retries older gaps. */
export function syncRecentGarminData(database: PrismaClient, userId: string, options: SyncOptions = {}) {
  return withSyncLock(database, userId, options, async (session, connection): Promise<GarminSyncResult> => {
    const today = localDateKey(options.now ?? new Date(), session.timeZone);
    const cutoff = retentionCutoff(today, connection.user.retentionDays);
    const missedFrom = recentRangeStart(today, connection.syncedThrough ? dateToKey(connection.syncedThrough) : null);
    const start = cutoff && cutoff > missedFrom ? cutoff : missedFrom;
    const total: GarminSyncResult = { metricsProcessed: 0, activitiesProcessed: 0, warnings: [] };

    for (const [index, window] of splitWindows(start, today).entries()) {
      if (index) await pause(session.options.pauseMs);
      addResult(total, await importWindow(database, session, window.start, window.end));
      await database.garminConnection.updateMany({
        where: { userId },
        data: { syncedThrough: dateFromKey(window.end) },
      });
    }
    await database.garminConnection.updateMany({ where: { userId }, data: { lastSyncAt: new Date() } });

    let after = dateFromKey("1970-01-01");
    for (let count = 0; count < GAP_WINDOWS_PER_RUN; count += 1) {
      const gap = await database.garminSyncGap.findFirst({
        where: { userId, date: { gt: after, lt: dateFromKey(start) }, attempts: { lt: MAX_GAP_ATTEMPTS } },
        orderBy: { date: "asc" },
      });
      if (!gap) break;
      const from = dateToKey(gap.date);
      const to = [addDays(from, WINDOW_DAYS - 1), addDays(start, -1)].sort()[0];
      await pause(session.options.pauseMs);
      try {
        addResult(total, await importWindow(database, session, from, to, { past: true }));
      } catch (error) {
        // Today's data is already in; a failed retry must not turn this into a failed sync.
        if (!(error instanceof GarminSyncError)) throw error;
        break;
      }
      after = dateFromKey(to);
    }
    await checkAlerts(database, userId, options.now);
    return total;
  });
}

/** Oldest stored day that holds a reading or an activity. */
export async function oldestStoredDay(database: PrismaClient, userId: string, timeZone: string): Promise<string | null> {
  const [metric, activity] = await Promise.all([
    database.dailyMetric.findFirst({ where: { userId }, orderBy: { date: "asc" }, select: { date: true } }),
    database.activity.findFirst({ where: { userId }, orderBy: { startedAt: "asc" }, select: { startedAt: true } }),
  ]);
  const days = [
    ...(metric ? [dateToKey(metric.date)] : []),
    ...(activity ? [localDateKey(activity.startedAt, timeZone)] : []),
  ].sort();
  return days[0] ?? null;
}

export interface HistoryOptions extends SyncOptions {
  /** Start over from the newest day and continue back to the oldest data Garmin has. */
  full?: boolean;
}

/** Imports older data newest first, saving progress after each range so it can resume. */
export function importGarminHistory(database: PrismaClient, userId: string, options: HistoryOptions = {}) {
  return withSyncLock(database, userId, options, async (session, connection): Promise<HistoryResult> => {
    const startedAt = Date.now();
    const total: GarminSyncResult = { metricsProcessed: 0, activitiesProcessed: 0, warnings: [] };
    const today = localDateKey(options.now ?? new Date(), session.timeZone);
    const yearAgo = addDays(today, -HISTORY_DAYS);
    const cutoff = retentionCutoff(today, connection.user.retentionDays);
    let historyStart = connection.historyStart ? dateToKey(connection.historyStart) : null;
    let nextEnd = connection.historyNextEnd ? dateToKey(connection.historyNextEnd) : null;
    if (options.full) {
      historyStart = cutoff ?? FULL_HISTORY_FLOOR;
      nextEnd = dateToKey(initialSyncState(today).historyNextEnd);
      await database.garminConnection.updateMany({
        where: { userId },
        data: { historyStart: dateFromKey(historyStart), historyNextEnd: dateFromKey(nextEnd) },
      });
    }

    // Nothing older than the retention limit is fetched.
    if (cutoff && historyStart && historyStart < cutoff) historyStart = cutoff;
    if (cutoff && nextEnd && nextEnd < cutoff) {
      nextEnd = null;
      await database.garminConnection.updateMany({ where: { userId }, data: { historyNextEnd: null } });
    }

    while (historyStart && nextEnd) {
      const earliest: string = addDays(nextEnd, 1 - WINDOW_DAYS);
      const from: string = earliest > historyStart ? earliest : historyStart;
      const mayBeRefused = nextEnd < yearAgo;
      let ended = from <= historyStart;
      try {
        addResult(total, await importWindow(database, session, from, nextEnd, { past: true, mayBeRefused }));
      } catch (error) {
        if (!mayBeRefused || !(error instanceof GarminSyncError) || !error.refused) throw error;
        ended = true; // Garmin serves nothing this old.
      }
      if (!ended && historyStart === FULL_HISTORY_FLOOR) {
        const oldest: string = await oldestStoredDay(database, userId, session.timeZone) ?? today;
        ended = from < addDays(oldest, -EMPTY_DAYS_BEFORE_STOP);
      }
      nextEnd = ended ? null : addDays(from, -1);
      await database.garminConnection.updateMany({
        where: { userId },
        data: { historyNextEnd: nextEnd ? dateFromKey(nextEnd) : null },
      });
      if (nextEnd) await pause(options.pauseMs ?? HISTORY_PAUSE_MS);
      if (nextEnd && Date.now() - startedAt >= (options.budgetMs ?? 20_000)) break;
    }
    // The limit may have been set while this import was running.
    await applyRetention(database, userId, options.now);
    if (connection.historyNextEnd && !nextEnd) await checkAlerts(database, userId, options.now);
    return { ...total, complete: nextEnd === null, nextEnd };
  }, true);
}

/** Daily run: every connected account gets recent data first, then history while time remains. */
export async function runScheduledSync(database: PrismaClient, options: SyncOptions = {}) {
  const deadline = Date.now() + (options.budgetMs ?? 200_000);
  const connections = await database.garminConnection.findMany({
    where: { apiKeyEncrypted: { not: null } },
    orderBy: { lastAttemptAt: { sort: "asc", nulls: "first" } },
    select: { userId: true, historyNextEnd: true },
  });
  const summary = { accounts: connections.length, synced: 0, failed: 0, skipped: 0 };
  const synced: typeof connections = [];
  for (const connection of connections) {
    if (Date.now() >= deadline) {
      summary.skipped += 1;
      continue;
    }
    try {
      await syncRecentGarminData(database, connection.userId, options);
      summary.synced += 1;
      synced.push(connection);
    } catch (error) {
      summary.failed += 1;
      console.error("Scheduled Garmin sync failed.", error instanceof GarminSyncError ? error.message : "UnexpectedError");
    }
  }
  for (const connection of synced) {
    const budgetMs = deadline - Date.now();
    if (!connection.historyNextEnd || budgetMs <= 0) continue;
    try {
      await importGarminHistory(database, connection.userId, { ...options, budgetMs });
    } catch (error) {
      console.error("Scheduled Garmin history import paused.", error instanceof GarminSyncError ? error.message : "UnexpectedError");
    }
  }
  return summary;
}
