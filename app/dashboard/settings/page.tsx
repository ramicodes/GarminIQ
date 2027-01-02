import { getServerSession } from "next-auth";
import { GarminConnectionForm } from "@/components/dashboard/garmin-connection-form";
import { GoogleHealthConnection } from "@/components/dashboard/google-health-connection";
import { InvitePeople } from "@/components/dashboard/invite-people";
import { DataControls } from "@/components/dashboard/data-controls";
import { SignInMethods } from "@/components/dashboard/sign-in-methods";
import { ProfileEditor } from "@/components/dashboard/profile-editor";
import { GarminSyncStatus } from "@/components/dashboard/garmin-sync-status";
import { authOptions } from "@/lib/auth";
import { addDays, dateToKey, DEFAULT_TIME_ZONE, formatDateKey } from "@/lib/dates";
import { FULL_HISTORY_FLOOR, oldestStoredDay } from "@/lib/garmin/runner";
import { googleHealthCredentials } from "@/lib/google-health/api";
import { isOwner, listInvitations } from "@/lib/invitations";
import { GOOGLE, googleCredentials, isRecentSignIn } from "@/lib/google-sign-in";
import { getPrisma } from "@/lib/prisma";
import { isPublicRegistrationEnabled } from "@/lib/registration";
import { isRetentionDays } from "@/lib/retention";
import { readGuidanceProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ google?: string | string[]; health?: string | string[] }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user.id) return null;
  const userId = session.user.id;
  const { google: googleNotice, health: healthResult } = await searchParams;
  const database = getPrisma();
  const [user, connection, gapGroups, storedDays, storedActivities, records, health, owner] = await Promise.all([
    database.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true, signInIdentities: { where: { provider: GOOGLE }, select: { email: true } }, timeZone: true, retentionDays: true, ageYears: true, heightCm: true, weightKg: true, sex: true, trainingBackground: true, goal: true } }),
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
    database.googleHealthConnection.findUnique({ where: { userId }, select: { lastSyncAt: true, historyNextEnd: true } }),
    isOwner(database, userId),
  ]);
  if (!user) return null;
  const timeZone = user.timeZone ?? DEFAULT_TIME_ZONE;
  const oldest = await oldestStoredDay(database, userId, timeZone);
  const retentionDays = isRetentionDays(user.retentionDays) ? user.retentionDays : null;
  const historyStart = connection?.historyStart ? dateToKey(connection.historyStart) : null;
  const nextEnd = connection?.historyNextEnd ? dateToKey(connection.historyNextEnd) : null;
  const healthNextEnd = health?.historyNextEnd ? dateToKey(health.historyNextEnd) : null;
  const invitations = owner && googleCredentials() && !isPublicRegistrationEnabled() ? await listInvitations(database) : null;
  const fullDate = (key: string) => formatDateKey(key, { dateStyle: "medium" });

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-8">
        <h1 className="text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.04em]">Settings</h1>
        <p className="mt-4 text-[17px] text-muted">Manage your profile, where your readings come from, and your data.</p>
      </div>
      <ProfileEditor
        profile={{ ageYears: user.ageYears ?? null, heightCm: user.heightCm ?? null, weightKg: user.weightKg ?? null, ...readGuidanceProfile(user) }}
        timeZone={timeZone}
        timeZones={[...new Set([timeZone, "UTC", ...Intl.supportedValuesOf("timeZone")])].sort()}
      />
      {/* One source per account: with both, every workout would be stored twice. */}
      {(health || (googleHealthCredentials() && !connection)) && (
        <GoogleHealthConnection
          connected={Boolean(health)}
          lastSync={health?.lastSyncAt?.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone }) ?? null}
          stored={{ since: oldest ? fullDate(oldest) : null, days: storedDays, activities: storedActivities }}
          reached={healthNextEnd ? fullDate(addDays(healthNextEnd, 1)) : null}
          notice={typeof healthResult === "string" ? healthResult : undefined}
        />
      )}
      {!health && <GarminConnectionForm connected={Boolean(connection)} />}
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
      <SignInMethods
        email={user.email}
        hasPassword={Boolean(user.passwordHash)}
        google={user.signInIdentities[0] ?? null}
        googleAvailable={Boolean(googleCredentials())}
        notice={typeof googleNotice === "string" ? googleNotice : undefined}
      />
      {invitations && <InvitePeople invitations={invitations} />}
      <DataControls
        retentionDays={retentionDays}
        signUpsOpen={isPublicRegistrationEnabled()}
        confirmation={user.passwordHash
          ? { by: "password" }
          : { by: "google", email: user.signInIdentities[0]?.email ?? user.email, recent: isRecentSignIn(session.signedInAt) }}
      />
    </div>
  );
}
