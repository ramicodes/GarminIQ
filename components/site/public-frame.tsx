import Link from "next/link";
import { Activity } from "lucide-react";
import { APP_NAME, isPolicyVisible } from "@/lib/site";

/** Header and footer shared by the pages anyone can open. */
export function PublicFrame({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold">
            <span className="grid size-9 place-items-center rounded-control bg-primary-soft text-primary"><Activity size={19} aria-hidden /></span>
            {APP_NAME}
          </Link>
          <a href="/sign-in" className="inline-flex h-10 items-center rounded-control border border-line bg-surface px-4 text-sm font-medium hover:bg-canvas">
            Sign in
          </a>
        </div>
      </header>
      {children}
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-6 text-xs leading-5 text-muted sm:flex-row sm:items-start sm:justify-between sm:px-6">
          <p className="max-w-2xl">
            {APP_NAME} is independent and is not made, endorsed or supported by Garmin. Garmin, Garmin Connect and Body
            Battery are trademarks of Garmin Ltd. or its subsidiaries.
          </p>
          {isPolicyVisible() && <a href="/privacy" className="shrink-0 font-semibold text-primary hover:underline">Privacy policy</a>}
        </div>
      </footer>
    </div>
  );
}
