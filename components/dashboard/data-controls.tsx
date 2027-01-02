"use client";

import { FormEvent, useState } from "react";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Download } from "lucide-react";
import { GoogleButton } from "@/components/auth/google-button";
import { Button } from "@/components/ui/button";
import { formatDateKey } from "@/lib/dates";
import { RETENTION_DAYS, type ExpiredData, type RetentionChange, type RetentionDays } from "@/lib/retention";
import { APP_NAME } from "@/lib/site";

const LABELS: Record<(typeof RETENTION_DAYS)[number], string> = { 90: "90 days", 180: "180 days", 365: "1 year" };
const NO_LIMIT = "none";
const DANGER_BUTTON = "bg-danger text-surface hover:bg-danger/90";
const FIELD = "h-10 w-full rounded-control border border-line bg-surface px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

const plural = (count: number, one: string, many: string) => `${count.toLocaleString("en")} ${count === 1 ? one : many}`;
const describe = ({ days, activities }: ExpiredData) =>
  `${plural(days, "day", "days")} of health data and ${plural(activities, "activity", "activities")}`;

/** How the person proves it is them: a password, or for accounts without one a fresh Google sign-in. */
export type Confirmation = { by: "password" } | { by: "google"; email: string; recent: boolean };

export function DataControls({ retentionDays, signUpsOpen, confirmation }: { retentionDays: RetentionDays; signUpsOpen: boolean; confirmation: Confirmation }) {
  return (
    <section className="mt-5 panel p-5 sm:p-8">
      <h2 className="text-xl font-semibold tracking-tight">Your data</h2>
      <Retention saved={retentionDays} />
      <div className="mt-6 border-t border-line pt-5">
        <h3 className="text-sm font-semibold">Download your data</h3>
        <p className="mt-1 text-sm leading-6 text-muted">
          One JSON file with your profile, daily health data, activities, alerts, experiments and any original Garmin records. It leaves out your password and the keys to Garmin or Google Health. The file is not encrypted, so keep it somewhere safe.
        </p>
        <a
          href="/api/data/export"
          className="mt-3 inline-flex h-10 items-center gap-2 rounded-control border border-line bg-surface px-4 text-sm font-medium transition-colors hover:bg-canvas"
        >
          <Download size={15} /> Download my data
        </a>
      </div>
      <div id="delete" className="mt-6 scroll-mt-24 border-t border-line pt-5">
        <h3 className="text-sm font-semibold">Delete your data</h3>
        <p className="mt-1 text-sm leading-6 text-muted">
          Deletion is immediate and cannot be undone, so download your data first if you may want it. The copies at Garmin and Google are not affected. Copies in database backups remain until those backups expire.
        </p>
        <Deletion
          scope="imported"
          confirmation={confirmation}
          title="Delete imported data"
          details={`Deletes all health data, activities, alerts and Garmin records, and disconnects Garmin or Google Health so the data does not come back. Your ${APP_NAME} account, profile and experiments stay, but experiments can no longer show an answer.`}
        />
        <Deletion
          scope="account"
          confirmation={confirmation}
          title="Delete account"
          details={`Deletes everything above and your ${APP_NAME} account, profile and experiments.${signUpsOpen ? "" : " Sign-ups are closed on this site, so you could not create a new account afterwards."}`}
        />
      </div>
    </section>
  );
}

function Retention({ saved }: { saved: RetentionDays }) {
  const router = useRouter();
  const [choice, setChoice] = useState<RetentionDays>(saved);
  const [current, setCurrent] = useState<RetentionDays>(saved);
  const [question, setQuestion] = useState<Extract<RetentionChange, { saved: false }> | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function choose(value: RetentionDays) {
    setChoice(value);
    setQuestion(null);
    setMessage("");
    setError("");
  }

  async function save(confirm: boolean) {
    setPending(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/data/retention", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retentionDays: choice, confirm }),
      });
      const result = await response.json() as RetentionChange & { error?: string };
      if (!response.ok) {
        setError(result.error ?? "The setting could not be saved.");
        return;
      }
      if (!result.saved) {
        setQuestion(result);
        return;
      }
      setQuestion(null);
      setCurrent(choice);
      const removed = result.deleted.days + result.deleted.activities > 0;
      setMessage(`Saved.${removed ? ` Deleted ${describe(result.deleted)}.` : " Nothing was deleted."}`);
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-4">
      <label className="block text-sm font-semibold">
        How long to keep imported data
        <select
          className={`${FIELD} mt-2 block font-normal sm:max-w-sm`}
          value={choice ?? NO_LIMIT}
          disabled={pending}
          onChange={(event) => choose(event.target.value === NO_LIMIT ? null : Number(event.target.value) as RetentionDays)}
        >
          <option value={NO_LIMIT}>No time limit: keep until I delete it</option>
          {RETENTION_DAYS.map((days) => <option key={days} value={days}>{LABELS[days]}, then delete automatically</option>)}
        </select>
      </label>
      <p className="mt-2 text-xs leading-5 text-muted">
        With a time limit, older health data, activities, alerts and Garmin records are deleted once a day. Your profile and experiments are kept, but an experiment needs its readings to show an answer. Baselines use the last 60 days, and tested patterns use up to a year.
      </p>
      {question ? (
        <div role="alert" className="mt-3 rounded-control bg-danger-soft p-3.5 text-sm leading-6 text-danger">
          <p>
            This permanently deletes {describe(question.wouldDelete)} from before {formatDateKey(question.cutoff, { dateStyle: "medium" })}. Garmin may no longer have all of it.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button className={DANGER_BUTTON} disabled={pending} onClick={() => save(true)}>{pending ? "Deleting…" : "Delete and save"}</Button>
            <Button variant="outline" disabled={pending} onClick={() => choose(current)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <Button className="mt-3" disabled={pending || choice === current} onClick={() => save(false)}>{pending ? "Saving…" : "Save"}</Button>
      )}
      {message && <p role="status" className="mt-3 rounded-control bg-primary-soft px-3 py-2 text-sm text-primary">{message}</p>}
      {error && <p role="alert" className="mt-3 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

function Deletion({ scope, title, details, confirmation }: { scope: "imported" | "account"; title: string; details: string; confirmation: Confirmation }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/data/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, password }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Nothing was deleted. Try again.");
        return;
      }
      if (scope === "account") {
        await signOut({ callbackUrl: "/" });
        return;
      }
      setOpen(false);
      setMessage("Your imported data was deleted and Garmin is disconnected. You can also revoke the key in Garmin Connect.");
      // Reloads every part of the page that showed the deleted data or the connection.
      setTimeout(() => window.location.reload(), 4_000);
    } catch {
      setError("Could not reach the server. Reload the page to see whether the data was deleted.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-4 rounded-control border border-line bg-canvas p-3.5">
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-sm leading-6 text-muted">{details}</p>
      {open && confirmation.by === "google" && !confirmation.recent ? (
        <div className="mt-3">
          <p className="text-sm leading-6">First confirm that it is you. Nothing is deleted until you come back and choose it here.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <GoogleButton label="Confirm with Google" callbackUrl="/dashboard/settings#delete" emailHint={confirmation.email} className="h-10 text-sm" />
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </div>
      ) : open ? (
        <form className="mt-3" onSubmit={remove}>
          {confirmation.by === "google" ? (
            <p className="text-sm leading-6">You are signed in as <strong className="break-all font-semibold">{confirmation.email}</strong>. This cannot be undone.</p>
          ) : <label className="block text-sm font-medium">
            Enter your {APP_NAME} password to confirm
            <input required autoFocus name="password" type="password" autoComplete="current-password" maxLength={128} className={`${FIELD} mt-1.5 sm:max-w-sm`} />
          </label>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="submit" className={DANGER_BUTTON} disabled={pending}>
              {pending ? "Deleting…" : scope === "account" ? "Permanently delete my account" : "Permanently delete imported data"}
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => { setOpen(false); setError(""); }}>Cancel</Button>
          </div>
        </form>
      ) : !message && (
        <Button variant="outline" className="mt-3 text-danger" onClick={() => setOpen(true)}>{title}…</Button>
      )}
      {message && <p role="status" className="mt-3 rounded-control bg-primary-soft px-3 py-2 text-sm text-primary">{message}</p>}
      {error && <p role="alert" className="mt-3 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
