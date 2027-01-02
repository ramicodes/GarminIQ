import { formatDateKey, localDateKey } from "@/lib/dates";

export const KEY_VALIDITY_DAYS = [30, 90, 180, 365] as const;
const DAY_MS = 86_400_000;
const KEY_WARNING_DAYS = 7;
const STALE_AFTER_MS = 2 * DAY_MS;

export interface ConnectionHealth {
  hasApiKey: boolean;
  apiKeyExpiresAt: Date | null;
  lastSyncAt: Date | null;
  lastSyncError: string | null;
  connectedAt: Date;
}

/** The single most important thing to act on, or null when the connection is healthy. */
export function connectionNotice(connection: ConnectionHealth | null, timeZone: string, now = new Date()): string | null {
  if (!connection) return null;
  if (!connection.hasApiKey) return "Add your Garmin API key again to turn on daily sync.";

  const expiresIn = connection.apiKeyExpiresAt ? connection.apiKeyExpiresAt.getTime() - now.getTime() : null;
  if (expiresIn !== null && expiresIn <= 0) return "Your Garmin API key has expired. Create a new one to keep syncing.";
  if (connection.lastSyncError) return `The last Garmin sync failed: ${connection.lastSyncError}`;
  if (expiresIn !== null && connection.apiKeyExpiresAt && expiresIn <= KEY_WARNING_DAYS * DAY_MS) {
    return `Your Garmin API key expires on ${formatDateKey(localDateKey(connection.apiKeyExpiresAt, timeZone))}. Replace it before then to keep syncing.`;
  }
  return staleNotice("Garmin", connection, timeZone, now);
}

type SyncTimes = Pick<ConnectionHealth, "lastSyncAt" | "connectedAt">;

function staleNotice(source: string, { lastSyncAt, connectedAt }: SyncTimes, timeZone: string, now: Date): string | null {
  if (now.getTime() - (lastSyncAt ?? connectedAt).getTime() <= STALE_AFTER_MS) return null;
  return lastSyncAt
    ? `${source} last synced on ${formatDateKey(localDateKey(lastSyncAt, timeZone))}. Daily sync may not be running.`
    : `${source} is connected but has not synced yet.`;
}

/** The same for an account that uses Google Health. */
export function healthNotice(connection: SyncTimes & { lastSyncError: string | null }, timeZone: string, now = new Date()): string | null {
  return connection.lastSyncError
    ? `The last Google Health sync failed: ${connection.lastSyncError}`
    : staleNotice("Google Health", connection, timeZone, now);
}
