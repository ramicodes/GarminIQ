"use client";

import { Activity, BookOpenText, CalendarDays, ClipboardList, Ellipsis, FlaskConical, LogOut, MessageCircle, Settings2, Sun, TrendingUp, Watch } from "lucide-react";
import { signOut } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AppLink, useIsDemo } from "@/components/dashboard/app-link";
import { SOURCE_NAME, SyncButton, type DataSource } from "@/components/dashboard/sync-button";
import { Backdrop } from "@/components/visual/backdrop";
import { Mark } from "@/components/visual/mark";
import { ThemeToggle } from "@/components/visual/theme-toggle";
import { DEMO_SETUP_PATH, toDemoPath } from "@/lib/demo/path";
import { APP_NAME } from "@/lib/site";

const allPages = [
  { label: "Today", href: "/dashboard", icon: Sun },
  { label: "Experiments", href: "/dashboard/experiments", icon: FlaskConical },
  { label: "Trends", href: "/dashboard/trends", icon: TrendingUp },
  { label: "Training", href: "/dashboard/activities", icon: Activity },
  { label: "Calendar", href: "/dashboard/calendar", icon: CalendarDays },
  { label: "Weekly", href: "/dashboard/weekly", icon: ClipboardList },
  { label: "Guide", href: "/dashboard/metrics", icon: BookOpenText },
];
const ASSISTANT = { label: "Ask", href: "/dashboard/assistant", icon: MessageCircle };
/** The phone bar has room for four pages; the rest sit under More. */
const PHONE_PAGES = 4;

export function DashboardShell({
  children,
  userName,
  source,
  notice,
  assistant,
}: {
  children: React.ReactNode;
  userName: string;
  /** Where this account's readings come from; null until something is connected. */
  source: DataSource | null;
  notice: string | null;
  /** Whether this account may use the assistant. */
  assistant: boolean;
}) {
  const pathname = usePathname();
  const pages = assistant ? [...allPages, ASSISTANT] : allPages;
  const demo = useIsDemo();
  const isActive = (page: string) => {
    const href = demo ? toDemoPath(page) : page;
    return pathname === href || (page !== "/dashboard" && pathname.startsWith(`${href}/`));
  };
  const initials = userName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "U";
  const account = (
    <>
      <div className="px-3 pb-2 pt-1">
        <div className="truncate text-sm font-semibold">{userName}</div>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
          <Watch size={13} aria-hidden="true" /> {demo ? "Made-up data" : source ? `${SOURCE_NAME[source]} connected` : "Nothing connected"}
        </div>
      </div>
      <MenuLink href="/dashboard/settings" icon={<Settings2 size={17} />}>{demo ? "Use your own data" : "Settings"}</MenuLink>
      {demo ? (
        <MenuLink href="/" icon={<LogOut size={17} />}>Leave the demo</MenuLink>
      ) : (
        <button type="button" onClick={() => void signOut({ callbackUrl: "/sign-in" })} className={menuItem}>
          <LogOut size={17} /> Sign out
        </button>
      )}
    </>
  );

  return (
    <Backdrop>
      <a href="#content" className="sr-only z-50 rounded-control bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-5">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-2 rounded-full border border-line/70 bg-surface/90 pl-4 pr-2 shadow-card">
          <AppLink href="/dashboard" className="flex items-center gap-2 text-base font-semibold tracking-tight">
            <Mark size={28} /> {APP_NAME}
          </AppLink>
          <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
            {pages.map(({ label, href }) => (
              <AppLink
                key={href}
                href={href}
                aria-current={isActive(href) ? "page" : undefined}
                className={`rounded-full px-3 py-2 text-sm font-medium transition-colors xl:px-4 ${
                  isActive(href) ? "bg-ink text-canvas" : "text-muted hover:bg-primary-soft hover:text-ink"
                }`}
              >
                {label}
              </AppLink>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            {demo ? (
              <AppLink href={DEMO_SETUP_PATH} className="inline-flex h-9 items-center whitespace-nowrap rounded-full bg-primary px-4 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90">
                Use your own data
              </AppLink>
            ) : <SyncButton source={source} />}
            <ThemeToggle />
            <Menu
              label="Account"
              className="hidden lg:block"
              panelClassName="right-0 top-12"
              button={<span className="grid size-9 place-items-center rounded-full bg-primary-mid text-xs font-bold text-ink">{initials}</span>}
            >
              {account}
            </Menu>
          </div>
        </div>
      </header>

      {demo && (
        <p className="mx-auto mt-3 max-w-[1320px] px-7 text-center text-sm text-muted sm:px-9">
          You&apos;re in the demo. Alex isn&apos;t a real person, and every reading is made up.
        </p>
      )}
      {notice && (
        <div role="status" className="mx-auto mt-3 max-w-[1320px] px-3 sm:px-5">
          <p className="rounded-card bg-warning-soft px-5 py-3 text-sm text-warning">
            {notice} <AppLink href="/dashboard/settings" className="font-semibold underline">Open Settings</AppLink>
          </p>
        </div>
      )}
      <main id="content" className="mx-auto max-w-[1320px] px-4 pb-32 pt-8 sm:px-6 lg:pb-16">{children}</main>

      <nav aria-label="Main navigation" className="fixed inset-x-3 bottom-3 z-30 mx-auto grid max-w-md grid-cols-[1fr_1.4fr_1fr_1fr_1fr] rounded-full border border-line/70 bg-surface p-1.5 shadow-card lg:hidden">
        {pages.slice(0, PHONE_PAGES).map(({ label, href, icon: Icon }) => (
          <AppLink key={href} href={href} aria-current={isActive(href) ? "page" : undefined} className={phoneItem(isActive(href))}>
            <Icon size={19} aria-hidden="true" /> {label}
          </AppLink>
        ))}
        <Menu
          label="More pages"
          panelClassName="bottom-16 right-0"
          button={<span className={phoneItem([...pages.slice(PHONE_PAGES).map(({ href }) => href), "/dashboard/settings"].some(isActive))}><Ellipsis size={19} aria-hidden="true" /> More</span>}
        >
          {pages.slice(PHONE_PAGES).map(({ label, href, icon: Icon }) => (
            <MenuLink key={href} href={href} icon={<Icon size={17} />}>{label}</MenuLink>
          ))}
          <div className="my-2 border-t border-line" />
          {account}
        </Menu>
      </nav>
    </Backdrop>
  );
}

const phoneItem = (active: boolean) =>
  `flex w-full flex-col items-center gap-0.5 rounded-full py-1.5 text-[11px] font-medium transition-colors ${active ? "bg-ink text-canvas" : "text-muted"}`;
const menuItem = "flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left text-sm font-medium transition-colors hover:bg-primary-soft";

function MenuLink({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return <AppLink href={href} className={menuItem}>{icon} {children}</AppLink>;
}

function Menu({ label, button, children, className = "", panelClassName }: {
  label: string;
  button: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  panelClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={root} className={`relative ${className}`}>
      <button ref={trigger} type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)} className="block w-full rounded-full">{button}</button>
      {open && <div className={`rise absolute z-40 w-60 panel p-2 shadow-card ${panelClassName}`}>{children}</div>}
    </div>
  );
}
