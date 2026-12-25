import { getServerSession } from "next-auth";
import { GarminConnectionForm } from "@/components/dashboard/garmin-connection-form";
import { authOptions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const connection = await getPrisma().garminConnection.findUnique({
    where: { userId: session.user.id },
    select: { accessTokenExpiresAt: true },
  });

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted">Manage the data connections for your account.</p>
      </div>
      <GarminConnectionForm
        connected={Boolean(connection)}
        expiresAt={connection?.accessTokenExpiresAt?.toISOString() ?? null}
      />
      <section className="mt-5 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-base font-semibold">Sign-in and Garmin are separate</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Your GarminIQ email and password authenticate you to this app. A Personal API key authorizes Garmin data access; it does not sign you in to Garmin Connect or act as your Garmin password.
        </p>
      </section>
    </div>
  );
}
