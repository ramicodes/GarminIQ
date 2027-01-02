import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicFrame } from "@/components/site/public-frame";
import { APP_HOST, APP_NAME, isPolicyVisible, POLICY_FACTS } from "@/lib/site";

export const metadata: Metadata = {
  title: `Privacy policy — ${APP_NAME}`,
  description: `What ${APP_NAME} stores about you, why, who else handles it, and how to have it deleted.`,
};

const STORED = [
  ["Account", "Email address, optional name, and a one-way hash of your password if you set one. We never store the password itself.", "You"],
  ["Google sign-in", "If you use it: the ID Google gives your account, its email address and, for a new account, your name. We get no access to anything else in your Google account.", "Google"],
  ["Profile", "Age, height, weight, sex, training background and goal, all optional, your time zone, and how long you chose to keep imported data", "You"],
  ["Daily health data", "Steps, active calories, resting heart rate, heart rate variability, sleep duration and score, stress, Body Battery and blood oxygen, where your device records them", "Garmin, or Google Health if you connect it"],
  ["Activities", "Type, start time, duration, distance, calories, heart rate, training effect and elevation", "Garmin, or Google Health if you connect it"],
  ["Original Garmin records", "The complete daily summary, sleep, heart rate variability and activity-list entries as Garmin sends them. These contain more detail than the app displays, and an activity entry can include its start location.", "Garmin"],
  ["Alerts", "Notices calculated from your readings, and whether you have acknowledged them", `${APP_NAME}`],
  ["Experiments", "The changes you choose to test, the dates, your daily check-ins, and any notes you mark, such as being ill or travelling", "You"],
  ["Assistant conversations", "The questions you ask the AI assistant, its answers, and how many you asked each day, if you turn it on", "You and the AI provider"],
  ["Garmin connection", `The credentials that let ${APP_NAME} read your Garmin data, stored encrypted, with the times and results of each sync`, "You and Garmin"],
  ["Google Health connection", "If you connect it: a credential that only lets us read sleep, health measurements and activity, stored encrypted, with the times and results of each sync", "Google"],
  ["Invitation", "Your email address, if the operator invited you", "The operator"],
  ["Sign-in protection", "Counters of recent sign-in and registration attempts, stored under a scrambled code rather than your email or IP address", "Your use of the site"],
];

const RECIPIENTS = [
  ["Garmin", `Your connection credentials and the dates requested. We do not send Garmin your ${APP_NAME} profile.`, "To retrieve your data"],
  ["Google", `If you sign in with Google: that you are signing in to ${APP_NAME}. If you connect Google Health: your credential and the dates requested. We send Google no health data.`, "To confirm who you are and to retrieve your data"],
  ["Vercel", "Everything that passes through the site", "Hosting"],
  ["Anthropic or OpenAI", "Only if you turn the assistant on: your questions and the readings, sessions, experiments and profile details needed to answer them. Never your name, email, Garmin credentials or activity locations. The assistant page names the provider in use.", "To write the assistant’s answers"],
  ["Neon", "All the data listed under “What we store”", "Storage"],
];

function Fact({ value, missing }: { value: string | null; missing: string }) {
  return value ?? <mark className="bg-warning-soft px-1 text-warning">[{missing}]</mark>;
}

function Contact() {
  const email = POLICY_FACTS.contactEmail;
  return email
    ? <a href={`mailto:${email}`} className="font-semibold text-primary hover:underline">{email}</a>
    : <Fact value={null} missing="privacy contact email" />;
}

function Section({ title, children }: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <section className="mt-9 space-y-3">
      <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>
      {children}
    </section>
  );
}

function List({ items }: { items: string[] }) {
  return <ul className="list-disc space-y-1.5 pl-5">{items.map((item) => <li key={item}>{item}</li>)}</ul>;
}

/** Rows stack on narrow screens, where three columns would not fit. */
function Table({ headings, rows }: { headings: [string, string, string]; rows: string[][] }) {
  return (
    <table className="w-full text-left text-sm leading-6">
      <thead className="max-sm:sr-only">
        <tr className="border-b border-line text-ink">
          {headings.map((heading) => <th key={heading} scope="col" className="py-2 pr-5 font-semibold">{heading}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, details, last]) => (
          <tr key={name} className="border-b border-line align-top max-sm:block max-sm:py-3">
            <th scope="row" className="font-semibold text-ink max-sm:block sm:w-44 sm:py-3 sm:pr-5">{name}</th>
            <td className="max-sm:block sm:py-3 sm:pr-5">{details}</td>
            <td className="max-sm:block sm:w-40 sm:py-3">
              <span className="font-medium text-ink sm:hidden">{headings[2]}: </span>{last}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function PrivacyPage() {
  if (!isPolicyVisible()) notFound();
  const facts = POLICY_FACTS;

  return (
    <PublicFrame>
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <article className="rounded-card border border-line bg-surface p-5 text-sm leading-6 text-muted shadow-card sm:p-9">
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{APP_NAME} privacy policy</h1>
          <p className="mt-2">
            <strong className="font-semibold text-ink">Effective date:</strong>{" "}
            <Fact value={facts.effectiveDate} missing="date of publication" />
          </p>
          <p className="mt-4">
            This policy explains what {APP_NAME} stores about you, why, who else handles it, and how to have it deleted.{" "}
            {APP_NAME} is a personal dashboard for Garmin health and activity data, available at {APP_HOST}.
          </p>

          <Section title="Who is responsible">
            <p>
              {APP_NAME} is operated by <Fact value={facts.operatorName} missing="legal name of the person or organization" />,{" "}
              <Fact value={facts.operatorAddress} missing="postal address, country" />. For any privacy question or request,
              write to <Contact />.
            </p>
            <p>{APP_NAME} is independent. It is not made, endorsed or supported by Garmin.</p>
          </Section>

          <Section title="What we store">
            <Table headings={["Data", "Details", "Where it comes from"]} rows={STORED} />
            <p>
              We do not collect your Garmin password, minute-by-minute readings or complete GPS tracks. Our hosting provider
              processes IP addresses and request details to deliver and protect the site.
            </p>
          </Section>

          <Section title="Why we use it">
            <p>We use your data only to run {APP_NAME} for you:</p>
            <List items={[
              "to show your activity, sleep, recovery and trends, and calculate summaries such as readiness from them",
              "to put readings in the context of the profile details you choose to give",
              "to keep your Garmin history available to you over time",
              "to sign you in and protect accounts against misuse",
            ]} />
            <p>
              Health data is sensitive, so we process it only with your consent. You give it by connecting Garmin or Google Health and by
              entering profile details, and you can withdraw it at any time as described below.
            </p>
            <p>
              We do not sell your data, show advertising, or use your data for marketing. What we receive from Google Health is
              used and shared only as the Google API Services User Data Policy allows, including its Limited Use requirements.
            </p>
          </Section>

          <Section title="Artificial intelligence">
            <p>
              {APP_NAME} has an optional assistant that answers questions about your data with an AI model. It is off until you
              agree on its page, which names the AI provider. Nothing is sent to an AI service before that. We do not use your
              data to train AI models, and the provider’s terms say that it does not either by default. Providers normally
              delete what they receive within 30 days. You can turn the assistant off at any time, which also deletes its
              conversations. Readiness and other summaries come from fixed calculations, not from AI.
            </p>
          </Section>

          <Section title="Who else handles it">
            <Table headings={["Recipient", "What they handle", "Why"]} rows={RECIPIENTS} />
            <p>
              The operator of {APP_NAME} can access the database when needed to maintain the service or answer your request.
              We may also disclose data where the law requires it. No one else receives it.
            </p>
            <p>
              Data is stored in London, United Kingdom, on Amazon Web Services infrastructure used by Neon. It is processed on
              Vercel’s servers, also in London. This may be outside the country where you live.
            </p>
          </Section>

          <Section title="Your Garmin or Google Health connection">
            <p>
              You choose whether to connect Garmin or Google Health, and you can disconnect in Settings at any time. Disconnecting deletes the
              stored credentials and stops new data from arriving.{" "}
              <strong className="font-semibold text-ink">It does not delete data already imported</strong>, so that you keep
              your history. To delete that too, use “Delete imported data” in Settings, which also disconnects them. For Google Health, both also withdraw our access at Google.
            </p>
            <p>
              You can also withdraw {APP_NAME}’s access from your Garmin or Google account. Your use of Garmin’s own services is covered
              by{" "}
              <a href="https://www.garmin.com/privacy/connect" className="font-semibold text-primary hover:underline">Garmin’s privacy policy</a>.
            </p>
          </Section>

          <Section title="How long we keep it">
            <p>
              You decide how long imported data is kept. Unless you set a limit, we keep it until you delete it, even if Garmin
              later removes its own copy. In Settings you can choose to keep only the past 90 days, 180 days or 1 year. Older
              health data, activities, alerts and Garmin records are then deleted when you save the choice and once a day after
              that. Your account and profile are kept until you delete your account. Experiments are kept until
              you delete them or your account. Assistant conversations are kept until you delete them, turn the
              assistant off or delete your imported data, and your time limit applies to them too.
            </p>
            <p>
              When you delete data, it is removed from the live database immediately. Copies in backups expire within{" "}
              <Fact value={facts.backupRetention} missing="backup retention period" />.
            </p>
          </Section>

          <Section title="Your choices and rights">
            <p>In Settings, at any time, you can:</p>
            <List items={[
              "download your data as a file, including Garmin’s original records",
              "choose how long imported data is kept",
              "delete your imported data, or your whole account",
              "disconnect Garmin or Google Health, which withdraws your consent to receive new data",
            ]} />
            <p>
              Write to <Contact /> to correct something you cannot change in the app, to object to how we use your data, or if
              you cannot sign in. We will confirm that the request comes from you and answer within 30 days. Depending on where
              you live, you may have further rights, including the right to complain to your data protection authority.
            </p>
          </Section>

          <Section title="Cookies">
            <p>
              {APP_NAME} uses only the cookies needed to sign you in and keep the sign-in form secure. There are no analytics,
              advertising or tracking cookies.
            </p>
          </Section>

          <Section title="Security">
            <p>
              The site is served over HTTPS. Passwords are hashed, and Garmin and Google Health credentials are encrypted with AES-256-GCM before
              they are stored. Neon encrypts everything in the database and accepts only encrypted connections. Each account can
              see only its own data, and repeated sign-in attempts are limited.
            </p>
            <p>Your data is linked to your account so that we can show it to you, which means it is not anonymous.</p>
            <p>
              No system is completely secure. If a breach affects your data, we will tell you without undue delay, and notify
              Garmin or Google and the authorities where required.
            </p>
          </Section>

          <Section title="Age">
            <p>{APP_NAME} is for adults. You must be 18 or older to create an account.</p>
          </Section>

          <Section title="Not medical advice">
            <p>
              {APP_NAME} provides information, not diagnosis or treatment. Do not use it for medical decisions or emergencies.
            </p>
          </Section>

          <Section title="Changes">
            <p>
              We will post changes here with a new effective date. If a change affects how we use your health data, or adds
              another data source, we will tell account holders before it takes effect.
            </p>
          </Section>
        </article>
      </main>
    </PublicFrame>
  );
}
