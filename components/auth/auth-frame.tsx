import Link from "next/link";
import { Aura } from "@/components/visual/aura";
import { Backdrop } from "@/components/visual/backdrop";
import { Mark } from "@/components/visual/mark";
import { ThemeToggle } from "@/components/visual/theme-toggle";
import { APP_NAME } from "@/lib/site";

const BARS = [
  { color: "text-sleep", top: 18, height: 52, dot: 58 },
  { color: "text-ready", top: 6, height: 66, dot: 22 },
  { color: "text-heart", top: 26, height: 48, dot: 44 },
  { color: "text-move", top: 14, height: 60, dot: 34 },
];

/** Sign-in pages: the form beside the range bars the app is built around. */
export function AuthFrame({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Backdrop>
      <div className="grid min-h-dvh lg:grid-cols-2">
        <div className="relative hidden overflow-hidden lg:grid lg:place-items-center" aria-hidden="true">
          <Aura variant="orb" colors={["ready", "primary", "sleep"]} className="absolute aspect-square w-[min(90%,680px)]" />
          <div className="relative flex h-[min(60vh,460px)] gap-10">
            {BARS.map(({ color, top, height, dot }, index) => (
              <span key={color} className={`rise relative w-9 ${color}`} style={{ animationDelay: `${index * 110}ms` }}>
                <span className="absolute inset-x-0 rounded-full bg-ink/25" style={{ top: `${top}%`, height: `${height}%` }} />
                <span className="absolute left-1/2 size-12 -translate-x-1/2 rounded-full border-4 border-ink bg-current" style={{ top: `${dot}%` }} />
              </span>
            ))}
          </div>
        </div>
        <main className="grid place-items-center px-4 py-8 sm:px-8">
          <div className="w-full max-w-[460px]">
            <div className="mb-6 flex items-center justify-between">
              <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Mark size={32} /> {APP_NAME}</Link>
              <ThemeToggle />
            </div>
            <section className="panel p-6 sm:p-9">{children}</section>
          </div>
        </main>
      </div>
    </Backdrop>
  );
}
