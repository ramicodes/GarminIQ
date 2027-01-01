import { ChevronDown, ExternalLink } from "lucide-react";
import { APP_NAME } from "@/lib/site";

const LINK = "font-semibold text-primary hover:underline";
const KEY_PAGE = "https://connect.garmin.com/app/settings/personalApiToken";
const GARMIN_FAQ = "https://developer.garmin.com/gc-developer-program/personal/personal-faq/";

/** Steps from Garmin's Personal API page and FAQ, checked 30 December 2026. Open until Garmin is connected. */
export function GarminKeyGuide({ connected }: { connected: boolean }) {
  return (
    <details key={String(connected)} open={!connected} className="group mt-5 rounded-control border border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-control px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        How to get your Garmin API key
        <ChevronDown size={16} aria-hidden className="shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-line px-4 py-4 text-sm leading-6">
        <p className="text-muted">
          A key lets {APP_NAME} read your Garmin data without your Garmin password. Garmin issues it from your own account, with no application or approval.
        </p>
        <GarminKeySteps>
          <li>Paste the key below, choose the same period, and select <strong>{connected ? "Replace API key" : "Connect Garmin"}</strong>.</li>
        </GarminKeySteps>
        <p className="mt-4 text-muted">
          <strong className="text-ink">Lost or expired key?</strong> Create a new one on the same page, deleting the old key first if Garmin asks, and paste it here. Your imported data stays.
        </p>
        <p className="mt-2 text-muted">
          <strong className="text-ink">Whose key?</strong> Garmin issues the key for your own non-commercial use and its terms do not let you share it with anyone else. Connect a key only if you run this copy of {APP_NAME} yourself.{" "}
          <a href={GARMIN_FAQ} target="_blank" rel="noreferrer" className={LINK}>Garmin&apos;s Personal API FAQ</a>
        </p>
      </div>
    </details>
  );
}

/** Making a key on Garmin's own page, followed by what to do with it. */
export function GarminKeySteps({ children }: { children: React.ReactNode }) {
  return (
    <ol className="mt-3 list-decimal space-y-2 pl-5 marker:font-semibold marker:text-primary">
      <li>
        Open{" "}
        <a href={KEY_PAGE} target="_blank" rel="noreferrer" className={LINK}>
          Garmin&apos;s Personal API Key page <ExternalLink size={13} aria-hidden className="inline align-[-1px]" />
        </a>{" "}
        in a browser and sign in with the account your watch syncs to.
      </li>
      <li>Select <strong>Create Key</strong>, then read and accept Garmin&apos;s terms.</li>
      <li>Choose how long the key lasts: 30, 90 or 180 days, or one year. A longer period means replacing it less often.</li>
      <li>Select <strong>Create</strong> and copy the key before you select <strong>Done</strong>. Garmin shows it only once.</li>
      {children}
    </ol>
  );
}
