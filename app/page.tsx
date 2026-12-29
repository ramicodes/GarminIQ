import Image from "next/image";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { PublicFrame } from "@/components/site/public-frame";
import { authOptions } from "@/lib/auth";
import { isPublicRegistrationEnabled } from "@/lib/registration";
import { APP_NAME, APP_TAGLINE } from "@/lib/site";
import preview from "@/public/overview-sample.png";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    title: "Your day against your own normal",
    text: "Readiness compares last night's sleep, heart rate variability and resting heart rate with your past 60 days, and shows what moved the score.",
  },
  {
    title: "Changes worth a look",
    text: "Alerts point out a week outside your usual range, or a night when several signals were unusual together.",
  },
  {
    title: "Your history in one place",
    text: "Browse activities, health trends and a calendar of every stored day, from the past week to your full history.",
  },
  {
    title: "Metrics explained, with their limits",
    text: "The guide sets each reading beside published health guidance and says plainly what a wearable can't tell you.",
  },
];

export default async function HomePage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.id) redirect("/dashboard");
  const registrationOpen = isPublicRegistrationEnabled();

  return (
    <PublicFrame>
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="max-w-2xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
          {APP_TAGLINE}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
          {APP_NAME} is a private dashboard that brings your Garmin activity, sleep and recovery data together and shows how each
          day compares with your own history.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
          <a
            href={registrationOpen ? "/register" : "/sign-in"}
            className="inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary/90"
          >
            {registrationOpen ? "Create an account" : "Sign in"}
          </a>
          {!registrationOpen && <p className="text-sm text-muted">New accounts are not open yet.</p>}
        </div>

        <figure className="mt-10">
          <Image
            src={preview}
            alt="A readiness score of 88 with the heart rate variability, sleep and resting heart rate readings behind it, beside averages for the past week"
            sizes="(min-width: 1024px) 976px, (min-width: 640px) 100vw, 180vw"
            priority
            className="h-auto w-full rounded-card border border-line object-cover object-left max-sm:aspect-[57/54]"
          />
          <figcaption className="mt-2 text-xs text-muted">Part of the overview page, with made-up sample data.</figcaption>
        </figure>

        <section aria-labelledby="features" className="mt-14">
          <h2 id="features" className="text-xl font-semibold tracking-tight">What it shows you</h2>
          <dl className="mt-5 grid gap-x-10 gap-y-7 sm:grid-cols-2">
            {FEATURES.map(({ title, text }) => (
              <div key={title}>
                <dt className="text-sm font-semibold">{title}</dt>
                <dd className="mt-1 text-sm leading-6 text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="data" className="mt-14 rounded-card border border-line bg-surface p-5 shadow-card sm:p-7">
          <h2 id="data" className="text-xl font-semibold tracking-tight">Your data stays yours</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-6 text-muted">
            <li>You choose whether to connect Garmin, and you can disconnect at any time.</li>
            <li>You can download your data, choose how long it is kept, or delete it whenever you like.</li>
            <li>Your readings are used only to run your own dashboard. They are never sold or used for advertising.</li>
            <li>No health data is sent to AI services.</li>
          </ul>
          <p className="mt-4 border-t border-line pt-4 text-sm leading-6 text-muted">
            {APP_NAME} provides information, not diagnosis or treatment. Do not use it for medical decisions or emergencies.
          </p>
        </section>
      </main>
    </PublicFrame>
  );
}
