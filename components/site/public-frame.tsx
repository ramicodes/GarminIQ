import Link from "next/link";
import { Backdrop } from "@/components/visual/backdrop";
import { Mark } from "@/components/visual/mark";
import { ThemeToggle } from "@/components/visual/theme-toggle";
import { APP_NAME, isPolicyVisible } from "@/lib/site";

/** Header and footer shared by the pages anyone can open. */
export function PublicFrame({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Backdrop>
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-5">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between rounded-full border border-line/70 bg-surface/90 pl-4 pr-2 shadow-card">
          <Link href="/" className="flex items-center gap-2 text-base font-semibold tracking-tight"><Mark size={28} /> {APP_NAME}</Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <a href="/sign-in" className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-medium text-canvas transition-opacity hover:opacity-85">Sign in</a>
          </div>
        </div>
      </header>
      {children}
      <footer className="border-t border-line bg-canvas/70">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-5 py-8 text-xs leading-5 text-muted sm:flex-row sm:items-start sm:justify-between sm:px-8">
          <p className="max-w-2xl">
            {APP_NAME} is independent and is not made, endorsed or supported by Garmin. Garmin, Garmin Connect and Body
            Battery are trademarks of Garmin Ltd. or its subsidiaries.
          </p>
          {isPolicyVisible() && <a href="/privacy" className="shrink-0 font-semibold text-primary hover:underline">Privacy policy</a>}
        </div>
      </footer>
    </Backdrop>
  );
}
