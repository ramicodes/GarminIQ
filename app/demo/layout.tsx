import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DEMO_NAME } from "@/lib/demo/data";
import { APP_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `${APP_NAME} demo`,
  description: "Look around with made-up data. No account needed.",
  // Invented health readings don't belong in search results.
  robots: { index: false },
};

/** The dashboard with an invented person's readings. Nothing under /demo reads the database or the session. */
export default function DemoLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <DashboardShell userName={DEMO_NAME} garminConnected={false} garminNotice={null} assistant={false}>{children}</DashboardShell>;
}
