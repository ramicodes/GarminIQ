"use client";

import {
  Activity,
  Bell,
  CalendarDays,
  HeartPulse,
  LayoutDashboard,
  BookOpenText,
  Settings2,
  Watch,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { usePathname } from "next/navigation";
import { GarminSyncButton } from "@/components/dashboard/garmin-sync-button";

const navigation = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Activities", href: "/dashboard/activities", icon: Activity },
  { label: "Health trends", href: "/dashboard/trends", icon: HeartPulse },
  { label: "Metric guide", href: "/dashboard/metrics", icon: BookOpenText },
  { label: "Calendar", href: "/dashboard/calendar", icon: CalendarDays },
];

export function DashboardShell({
  children,
  userName,
  garminConnected,
}: {
  children: React.ReactNode;
  userName: string;
  garminConnected: boolean;
}) {
  const pathname = usePathname();
  const navContent = navigation.map(({ label, href, icon: Icon }) => {
    const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
    return (
    <a
      key={label}
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
        active ? "bg-teal-soft text-teal" : "text-muted hover:bg-canvas hover:text-ink"
      }`}
    >
      <Icon size={17} />
      {label}
    </a>
    );
  });
  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("") || "U";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-[250px] border-r border-line bg-white px-5 py-7 lg:flex lg:flex-col">
        <a href="/dashboard" className="flex items-center gap-3 px-2">
          <span className="grid size-10 place-items-center rounded-xl bg-teal-soft text-teal">
            <Activity size={21} strokeWidth={2.5} />
          </span>
          <span>
            <span className="block text-lg font-bold tracking-tight">GarminIQ</span>
            <span className="block text-[11px] text-muted">PERSONAL HEALTH</span>
          </span>
        </a>
        <div className="mt-12 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
          Workspace
        </div>
        <nav className="mt-3 space-y-1">
          {navContent}
        </nav>
        <div className="mt-auto rounded-xl border border-teal-border bg-teal-soft p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Watch size={16} className="text-teal" />
            Garmin Connect
          </div>
          <p className="mt-2 text-xs leading-5 text-muted">
            {garminConnected ? "Your Garmin API key is connected." : "Connect Garmin Personal API to import your health data."}
          </p>
          <a href="/dashboard/settings" className="mt-3 flex w-full items-center justify-center rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-teal">
            {garminConnected ? "Manage connection" : "Connect Garmin"}
          </a>
          <p className="mt-2 text-[10px] leading-4 text-muted">
            Garmin connection is separate from GarminIQ sign-in.
          </p>
        </div>
        <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-xs text-muted">
          <a href="/dashboard/settings" className="flex items-center gap-2 hover:text-teal">
            <Settings2 size={15} /> Settings
          </a>
          <button type="button" onClick={() => void signOut({ callbackUrl: "/sign-in" })} className="font-medium hover:text-teal">
            Sign out
          </button>
        </div>
      </aside>
      <div className="lg:pl-[250px]">
        <header className="sticky top-0 z-10 flex h-[68px] items-center justify-between border-b border-line bg-white px-5 md:px-9">
          <div className="hidden text-sm text-muted sm:block">Your health, in context</div>
          <div className="flex items-center gap-3">
            <GarminSyncButton connected={garminConnected} />
            <a href="/dashboard#anomaly-alerts" aria-label="View anomaly alerts" className="grid size-9 place-items-center rounded-lg border border-line text-muted transition-colors hover:bg-canvas hover:text-teal">
              <Bell size={17} />
            </a>
            <a href="/dashboard/settings" aria-label="Settings" className="grid size-9 place-items-center rounded-lg border border-line text-muted transition-colors hover:bg-canvas hover:text-teal">
              <Settings2 size={16} />
            </a>
            <span className="flex items-center gap-2 rounded-lg border border-line py-1 pl-1 pr-3">
              <span className="grid size-7 place-items-center rounded-md bg-teal-mid text-xs font-bold text-ink">{initials}</span>
              <span className="hidden max-w-36 truncate text-xs font-semibold sm:block">{userName}</span>
            </span>
            <button type="button" onClick={() => void signOut({ callbackUrl: "/sign-in" })} className="rounded-lg px-2.5 py-2 text-xs font-medium text-muted hover:bg-canvas hover:text-teal">
              Sign out
            </button>
          </div>
        </header>
        <nav aria-label="Main navigation" className="flex gap-1 overflow-x-auto border-b border-line bg-white px-4 py-2 lg:hidden">
          {navContent}
        </nav>
        <main className="mx-auto max-w-[1440px] px-5 py-8 md:px-9">{children}</main>
      </div>
    </div>
  );
}
