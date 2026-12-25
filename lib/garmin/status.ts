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
  const lastActivity = connection.lastSyncAt ?? connection.connectedAt;
  if (now.getTime() - lastActivity.getTime() > STALE_AFTER_MS) {
    return connection.lastSyncAt
      ? `Garmin last synced on ${formatDateKey(localDateKey(connection.lastSyncAt, timeZone))}. Daily sync may not be running.`
      : "Garmin is connected but has not synced yet.";
  }
  return null;
}
