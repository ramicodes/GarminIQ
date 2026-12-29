import { getServerSession } from "next-auth";
import { GarminConnectionForm } from "@/components/dashboard/garmin-connection-form";
import { DataControls } from "@/components/dashboard/data-controls";
import { ProfileEditor } from "@/components/dashboard/profile-editor";
import { GarminSyncStatus } from "@/components/dashboard/garmin-sync-status";
import { authOptions } from "@/lib/auth";
import { addDays, dateToKey, DEFAULT_TIME_ZONE, formatDateKey } from "@/lib/dates";
import { FULL_HISTORY_FLOOR, oldestStoredDay } from "@/lib/garmin/runner";
import { getPrisma } from "@/lib/prisma";
import { isPublicRegistrationEnabled } from "@/lib/registration";
import { isRetentionDays } from "@/lib/retention";
import { readGuidanceProfile } from "@/lib/profile";
import { APP_NAME } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const userId = session.user.id;
  const database = getPrisma();
  const [user, connection, gapGroups, storedDays, storedActivities, records] = await Promise.all([
    database.user.findUnique({ where: { id: userId }, select: { timeZone: true, retentionDays: true, ageYears: true, heightCm: true, weightKg: true, sex: true, trainingBackground: true, goal: true } }),
    database.garminConnection.findUnique({
      where: { userId },
      select: {
        lastSyncAt: true,
        apiKeyExpiresAt: true,
        historyStart: true,
        historyNextEnd: true,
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
  const timeZone = user?.timeZone ?? DEFAULT_TIME_ZONE;
  const oldest = await oldestStoredDay(database, userId, timeZone);
  const retentionDays = isRetentionDays(user?.retentionDays) ? user.retentionDays : null;
  const historyStart = connection?.historyStart ? dateToKey(connection.historyStart) : null;
  const nextEnd = connection?.historyNextEnd ? dateToKey(connection.historyNextEnd) : null;
  const fullDate = (key: string) => formatDateKey(key, { dateStyle: "medium" });

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-8">
        <h1 className="text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.04em]">Settings</h1>
        <p className="mt-4 text-[17px] text-muted">Manage your profile, your Garmin connection and your data.</p>
      </div>
      <ProfileEditor
        profile={{ ageYears: user?.ageYears ?? null, heightCm: user?.heightCm ?? null, weightKg: user?.weightKg ?? null, ...readGuidanceProfile(user) }}
        timeZone={timeZone}
        timeZones={[...new Set([timeZone, "UTC", ...Intl.supportedValuesOf("timeZone")])].sort()}
      />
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
          retentionDays={retentionDays}
          gaps={gapGroups.map((group) => ({ source: group.source, days: group._count }))}
        />
      )}
      <DataControls retentionDays={retentionDays} signUpsOpen={isPublicRegistrationEnabled()} />
      <section className="mt-5 panel p-5 sm:p-8">
        <h2 className="text-xl font-semibold tracking-tight">Sign-in and Garmin are separate</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Your {APP_NAME} email and password authenticate you to this app. A Personal API key authorizes Garmin data access; it does not sign you in to Garmin Connect or act as your Garmin password.
        </p>
      </section>
    </div>
  );
}
