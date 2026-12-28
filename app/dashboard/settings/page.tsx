import { getServerSession } from "next-auth";
import { GarminConnectionForm } from "@/components/dashboard/garmin-connection-form";
import { GarminSyncStatus } from "@/components/dashboard/garmin-sync-status";
import { authOptions } from "@/lib/auth";
import { HISTORY_DAYS } from "@/lib/garmin/runner";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const userId = session.user.id;
  const [connection, gapGroups] = await Promise.all([
    getPrisma().garminConnection.findUnique({
      where: { userId },
      select: {
        lastSyncAt: true,
        apiKeyExpiresAt: true,
        historyStart: true,
        historyNextEnd: true,
        user: { select: { timeZone: true } },
      },
    }),
    getPrisma().garminSyncGap.groupBy({
      by: ["source"],
      where: { userId },
      _count: true,
      orderBy: { source: "asc" },
    }),
  ]);
  const timeZone = connection?.user.timeZone;
  const remainingDays = connection?.historyStart && connection.historyNextEnd
    ? Math.round((connection.historyNextEnd.getTime() - connection.historyStart.getTime()) / 86_400_000) + 1
    : 0;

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
          history={{ importedDays: connection.historyStart ? HISTORY_DAYS - remainingDays : 0, totalDays: HISTORY_DAYS }}
          gaps={gapGroups.map((group) => ({ source: group.source, days: group._count }))}
        />
      )}
      <section className="mt-5 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-base font-semibold">Sign-in and Garmin are separate</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Your GarminIQ email and password authenticate you to this app. A Personal API key authorizes Garmin data access; it does not sign you in to Garmin Connect or act as your Garmin password.
        </p>
      </section>
    </div>
  );
}
