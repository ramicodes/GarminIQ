import { getServerSession } from "next-auth";
import { GarminConnectionForm } from "@/components/dashboard/garmin-connection-form";
import { GarminSyncStatus } from "@/components/dashboard/garmin-sync-status";
import { authOptions } from "@/lib/auth";
import { addDays, dateToKey, DEFAULT_TIME_ZONE, formatDateKey } from "@/lib/dates";
import { FULL_HISTORY_FLOOR, oldestStoredDay } from "@/lib/garmin/runner";
import { getPrisma } from "@/lib/prisma";
import { APP_NAME } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const userId = session.user.id;
  const database = getPrisma();
  const [connection, gapGroups, storedDays, storedActivities, records] = await Promise.all([
    database.garminConnection.findUnique({
      where: { userId },
      select: {
        lastSyncAt: true,
        apiKeyExpiresAt: true,
        historyStart: true,
        historyNextEnd: true,
        user: { select: { timeZone: true } },
      },
    }),
    database.garminSyncGap.groupBy({
      by: ["source"],
      where: { userId },
      _count: true,
      orderBy: { source: "asc" },
    }),
    database.dailyMetric.count({ where: { userId } }),
    database.activity.count({ where: { userId } }),
    database.garminRecord.count({ where: { userId } }),
  ]);
  const timeZone = connection?.user.timeZone ?? DEFAULT_TIME_ZONE;
  const oldest = await oldestStoredDay(database, userId, timeZone);
  const historyStart = connection?.historyStart ? dateToKey(connection.historyStart) : null;
  const nextEnd = connection?.historyNextEnd ? dateToKey(connection.historyNextEnd) : null;
  const fullDate = (key: string) => formatDateKey(key, { dateStyle: "medium" });

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted">Manage the data connections for your account.</p>
      </div>
      <GarminConnectionForm
        connected={Boolean(connection)}
      />
      {connection && (
        <GarminSyncStatus
          lastSync={connection.lastSyncAt?.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone }) ?? null}
          keyExpiry={connection.apiKeyExpiresAt?.toLocaleDateString("en", { dateStyle: "medium", timeZone }) ?? null}
          stored={{
            since: oldest ? fullDate(oldest) : null,
            days: storedDays,
            activities: storedActivities,
            records,
          }}
          history={{
            full: historyStart === FULL_HISTORY_FLOOR,
            reached: nextEnd ? fullDate(addDays(nextEnd, 1)) : null,
          }}
          gaps={gapGroups.map((group) => ({ source: group.source, days: group._count }))}
        />
      )}
      <section className="mt-5 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-base font-semibold">Sign-in and Garmin are separate</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Your {APP_NAME} email and password authenticate you to this app. A Personal API key authorizes Garmin data access; it does not sign you in to Garmin Connect or act as your Garmin password.
        </p>
      </section>
    </div>
  );
}
