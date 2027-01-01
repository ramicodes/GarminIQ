import { ExternalLink } from "lucide-react";
import { GarminKeySteps } from "@/components/dashboard/garmin-key-guide";
import { APP_NAME, REPOSITORY_URL } from "@/lib/site";

const LINK = "font-semibold text-primary hover:underline";
const OUT = { target: "_blank", rel: "noreferrer", className: LINK };

export default function DemoSetupPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.04em]">Use it with your own Garmin data</h1>
      <p className="mt-4 text-[17px] leading-7 text-muted">
        New accounts on this site are not open yet. Until they are, you can run your own copy of {APP_NAME} on your computer and connect it with a key from Garmin.
        Your readings then go from Garmin to your own database, and never to this site.
      </p>
      <p className="mt-4 rounded-card bg-primary-soft px-5 py-4 text-sm leading-6">
        You need a computer, and it helps to have used a terminal before. Never paste your Garmin key into a site or app that someone else runs. Garmin&apos;s terms don&apos;t let you share it.
      </p>

      <ol className="mt-8 space-y-5">
        <Step number={1} title="Install what it runs on">
          <p>
            Install <a href="https://nodejs.org/en/download" {...OUT}>Node.js 26 <Out /></a> and <a href="https://git-scm.com/downloads" {...OUT}>Git <Out /></a>.
            You also need an empty PostgreSQL database. <a href="https://neon.com" {...OUT}>Neon <Out /></a> has a free plan, and a database on your own computer works too.
            Copy its connection address, which starts with <code>postgresql://</code>.
          </p>
        </Step>
        <Step number={2} title={`Get your copy of ${APP_NAME}`}>
          <p>In a terminal, run these one at a time. The <a href={REPOSITORY_URL} {...OUT}>code is public on GitHub <Out /></a>.</p>
          <Commands>{`git clone ${REPOSITORY_URL}.git cadurel\ncd cadurel\nnpm install\nnpm run setup`}</Commands>
          <p>
            The last one makes a settings file called <code>.env</code> with new secret keys for your copy. Open it in a text editor, replace the
            address after <code>DATABASE_URL=</code> with yours, and save.
          </p>
        </Step>
        <Step number={3} title="Start it">
          <Commands>{"npm run db:migrate:deploy\nnpm run dev"}</Commands>
          <p>Then open <code>http://localhost:3000/register</code> in your browser and create an account. It exists only in your copy.</p>
        </Step>
        <Step number={4} title="Get a Garmin key and connect it">
          <p>Garmin issues the key from your own account, with no application or approval.</p>
          <GarminKeySteps>
            <li>In your copy, open <strong>Settings</strong>, paste the key, choose the same period, and select <strong>Connect Garmin</strong>.</li>
          </GarminKeySteps>
        </Step>
        <Step number={5} title="Bring in your readings">
          <p>
            Select <strong>Sync</strong> for the past week, or <strong>Import full history</strong> in Settings for everything Garmin has. Comparisons with your usual need at least 21 days of readings.
            Sync again whenever you want newer ones. To put your copy online with a daily sync, follow the <a href={`${REPOSITORY_URL}#readme`} {...OUT}>README <Out /></a>.
          </p>
        </Step>
      </ol>
      <p className="mt-8 text-sm leading-6 text-muted">{APP_NAME} is independent and is not made, endorsed or supported by Garmin. It provides information, not diagnosis or treatment.</p>
    </div>
  );
}

const Out = () => <ExternalLink size={13} aria-hidden className="inline align-[-1px]" />;

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <li className="panel p-5 sm:p-8">
      <h2 className="text-xl font-semibold tracking-tight"><span className="mr-2 text-primary">{number}.</span>{title}</h2>
      <div className="mt-3 space-y-3 leading-7 [&_code]:[overflow-wrap:anywhere] [&_code]:font-mono [&_code]:text-[0.9em]">{children}</div>
    </li>
  );
}

function Commands({ children }: { children: string }) {
  return <pre tabIndex={0} className="overflow-x-auto rounded-control bg-ink px-4 py-3 text-sm leading-7 text-canvas"><code className="!break-normal">{children}</code></pre>;
}
