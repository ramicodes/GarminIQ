import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { assistantFor } from "@/lib/assistant-model";
import { authOptions } from "@/lib/auth";
import { connectionNotice } from "@/lib/garmin/status";
import { getPrisma } from "@/lib/prisma";

export default async function AuthenticatedDashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in");

  const user = await getPrisma().user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true,
      email: true,
      timeZone: true,
      garminConnection: {
        select: { apiKeyEncrypted: true, apiKeyExpiresAt: true, lastSyncAt: true, lastSyncError: true, connectedAt: true },
      },
    },
  });
  if (!user) redirect("/sign-in");

  const garminNotice = connectionNotice(
    user.garminConnection && {
      hasApiKey: Boolean(user.garminConnection.apiKeyEncrypted),
      apiKeyExpiresAt: user.garminConnection.apiKeyExpiresAt,
      lastSyncAt: user.garminConnection.lastSyncAt,
      lastSyncError: user.garminConnection.lastSyncError,
      connectedAt: user.garminConnection.connectedAt,
    },
    user.timeZone,
  );

  return (
    <DashboardShell
      userName={user.name?.trim() || user.email}
      garminConnected={Boolean(user.garminConnection)}
      garminNotice={garminNotice}
      assistant={Boolean(assistantFor(user.email))}
    >
      {children}
    </DashboardShell>
  );
}
