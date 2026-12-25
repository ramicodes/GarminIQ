import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { authOptions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export default async function AuthenticatedDashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in");

  const user = await getPrisma().user.findUnique({
    where: { id: session.user.id },
    select: { name: true, email: true, garminConnection: { select: { id: true } } },
  });
  if (!user) redirect("/sign-in");

  return (
    <DashboardShell
      userName={user.name?.trim() || user.email}
      garminConnected={Boolean(user.garminConnection)}
    >
      {children}
    </DashboardShell>
  );
}
