import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { LivePreview } from "@/components/site/live-preview";
import { PublicFrame } from "@/components/site/public-frame";
import { RangeBar } from "@/components/visual/range-bar";
import { authOptions } from "@/lib/auth";
import { isPublicRegistrationEnabled } from "@/lib/registration";
import { APP_NAME } from "@/lib/site";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    title: "Your day against your own normal",
    visual: <SampleRanges />,
    span: "lg:col-span-4",
    text: "Readiness compares last night's sleep, heart rate variability and resting heart rate with your past 60 days, and shows what moved the score.",
  },
  {
    title: "Changes worth a look",
    visual: <SampleAlert />,
    span: "lg:col-span-2",
    text: "Alerts point out a week outside your usual range, or a night when several signals were unusual together.",
  },
  {
    title: "Your history in one place",
    visual: <SampleCalendar />,
    span: "lg:col-span-3",
    text: "Browse activities, health trends and a calendar of every stored day, from the past week to your full history.",
  },
  {
    title: "Metrics explained, with their limits",
    visual: <SampleGuide />,
    span: "lg:col-span-3",
    text: "The guide sets each reading beside published health guidance and says plainly what a wearable can't tell you.",
  },
];

export default async function HomePage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.id) redirect("/dashboard");
  const registrationOpen = isPublicRegistrationEnabled();

  return (
    <PublicFrame>
      <main className="mx-auto max-w-[1280px] px-4 pb-16 sm:px-8 sm:pb-24">
        <section className="grid items-center gap-x-12 gap-y-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(420px,540px)]">
          <div>
            <h1 className="max-w-2xl text-[clamp(2.75rem,6.4vw,5.5rem)] font-semibold leading-[0.96] tracking-[-0.05em]">Your training and recovery, against your own normal.</h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
              {APP_NAME} is a private dashboard that brings your Garmin activity, sleep and recovery data together and shows how each
              day compares with your own history.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a href="/demo" className="inline-flex h-14 items-center rounded-full bg-primary px-8 text-base font-semibold text-on-primary transition-transform hover:scale-[1.03]">
                Try the demo
              </a>
              <a href={registrationOpen ? "/register" : "/demo/setup"} className="inline-flex h-14 items-center rounded-full border border-line bg-surface/80 px-7 text-base font-semibold transition-colors hover:border-ink">
                {registrationOpen ? "Create an account" : "Use your own data"}
              </a>
            </div>
            <p className="mt-4 text-sm text-muted">No account needed. The demo uses made-up data.{!registrationOpen && " New accounts are not open yet."}</p>
          </div>
          <LivePreview />
        </section>

        <section aria-labelledby="features" className="pt-10">
          <h2 id="features" className="text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">What it shows you</h2>
          <div className="mt-8 grid gap-4 sm:gap-5 lg:grid-cols-6">
            {FEATURES.map(({ title, text, visual, span }) => (
              <article key={title} className={`panel flex flex-col justify-between gap-8 overflow-hidden p-6 sm:p-8 ${span}`}>
                <div aria-hidden="true">{visual}</div>
                <div>
                  <h3 className="text-2xl font-semibold tracking-tight">{title}</h3>
                  <p className="mt-2 max-w-xl leading-7 text-muted">{text}</p>
                </div>
              </article>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted">All pictures use made-up sample data.</p>
        </section>

        <section aria-labelledby="data" className="mt-16 rounded-[36px] bg-ink p-7 text-canvas sm:mt-24 sm:p-14">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr]">
            <h2 id="data" className="text-4xl font-semibold leading-[1.02] tracking-[-0.03em] sm:text-6xl">Your data stays yours</h2>
            <ul className="divide-y divide-canvas/20 text-lg leading-8">
              <li className="pb-4">You choose whether to connect Garmin, and you can disconnect at any time.</li>
              <li className="py-4">You can download your data, choose how long it is kept, or delete it whenever you like.</li>
              <li className="py-4">Your readings are used only to run your own dashboard. They are never sold or used for advertising.</li>
              <li className="pt-4">No health data is sent to AI services unless you turn on the assistant and agree to it.</li>
            </ul>
          </div>
        </section>
        <p className="mx-auto mt-8 max-w-2xl text-center text-sm leading-6 text-muted">
          {APP_NAME} provides information, not diagnosis or treatment. Do not use it for medical decisions or emergencies.
        </p>
      </main>
    </PublicFrame>
  );
}

function SampleRanges() {
  return (
    <div className="space-y-6">
      {([["sleep", 91, 71, 95], ["heart", 80, 56, 86], ["ready", 27, 28, 41]] as const).map(([color, value, low, high]) => (
        <RangeBar key={color} value={value} low={low} high={high} color={color} label="" />
      ))}
    </div>
  );
}

function SampleAlert() {
  const values = [58, 61, 57, 60, 59, 62, 58, 44, 41, 43, 40];
  return (
    <div className="flex h-24 items-end gap-2 text-heart">
      {values.map((value, index) => <span key={index} className={`flex-1 rounded-md bg-current ${index < 7 ? "opacity-30" : ""}`} style={{ height: `${(value - 25) * 2.6}%` }} />)}
    </div>
  );
}

function SampleCalendar() {
  return (
    <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1.5 text-move">
      {Array.from({ length: 42 }, (_, index) => <span key={index} className="aspect-square rounded-md bg-current" style={{ opacity: 0.12 + ((index * 37) % 11) * 0.075 }} />)}
    </div>
  );
}

function SampleGuide() {
  return (
    <svg viewBox="0 0 300 96" className="h-24 w-full text-sleep" preserveAspectRatio="none">
      <rect y="26" width="300" height="42" rx="12" fill="currentColor" opacity="0.2" />
      <path d="M4 58C30 30 48 66 76 48S126 28 152 50s42 24 66 0 46-30 78-14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
