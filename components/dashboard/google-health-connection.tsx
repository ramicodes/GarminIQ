"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, HeartPulse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/site";

const NOTICES: Record<string, string> = {
  cancelled: "Google Health was not connected, because access was not given.",
  partial: `${APP_NAME} needs all three permissions: sleep, health measurements and activity. Connect again and leave them ticked.`,
  "not-linked": "That Google account has no Google Health profile yet. Set up the Google Health app on your phone with the same account, then connect again.",
  failed: "Google Health could not be connected. Try again.",
};
/** A year takes a few rounds; the daily sync finishes whatever is left. */
const MAX_ROUNDS = 10;

interface SyncAnswer { complete?: boolean; onlyOtherApps?: boolean; metricsProcessed?: number; activitiesProcessed?: number; error?: string }

export function GoogleHealthConnection({ connected, lastSync, stored, reached, notice }: {
  connected: boolean;
  lastSync: string | null;
  stored: { since: string | null; days: number; activities: number };
  /** The oldest day an unfinished import has covered, or null when the past year is in. */
  reached: string | null;
  notice?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<"connect" | "import" | "disconnect" | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(notice && !connected ? NOTICES[notice] ?? "" : "");
  const started = useRef(false);

  async function importYear(again: boolean) {
    setPending("import");
    setError("");
    setMessage("");
    try {
      let found = 0;
      let answer: SyncAnswer = {};
      for (let round = 0; round < MAX_ROUNDS && answer.complete !== true; round += 1) {
        const response = await fetch(`/api/google-health/sync${again && round === 0 ? "?again=1" : ""}`, { method: "POST" });
        answer = await response.json() as SyncAnswer;
        if (!response.ok) {
          setError(answer.error ?? "Google Health data could not be imported.");
          return;
        }
        found += (answer.metricsProcessed ?? 0) + (answer.activitiesProcessed ?? 0);
        router.refresh();
      }
      setMessage(found
        ? answer.complete ? "Your data is in. New readings arrive once a day, or when you press Sync data." : "The newest data is in. Older days follow with the daily sync."
        : answer.onlyOtherApps
          ? "Google Health has readings, but none from Garmin Connect. Check on your phone that Garmin Connect shares with it."
          : "Connected, but Google Health has nothing to read yet. On your phone, open it and pull down on Today. Then press Sync data.");
    } catch {
      setError(`Could not reach ${APP_NAME}. What was imported so far is saved.`);
    } finally {
      setPending(null);
    }
  }

  useEffect(() => {
    if (!connected || lastSync || notice !== "connected" || started.current) return;
    started.current = true;
    void importYear(false);
    // Runs once, right after the person comes back from Google.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function change(method: "POST" | "DELETE") {
    setPending(method === "POST" ? "connect" : "disconnect");
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/google-health", { method });
      const result = await response.json() as { address?: string; error?: string };
      if (!response.ok) {
        setError(result.error ?? "Nothing was changed. Try again.");
      } else if (result.address) {
        window.location.assign(result.address);
        return;
      } else {
        setMessage(`Google Health is disconnected and ${APP_NAME}'s access is withdrawn. Imported data was kept.`);
        router.refresh();
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    }
    setPending(null);
  }

  return (
    <section id="google-health" className="mt-5 scroll-mt-24 panel p-5 sm:p-8">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-control bg-primary-soft text-primary"><HeartPulse size={19} /></span>
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Google Health</h2>
          <p className="mt-1 text-sm leading-5 text-muted">Brings in what Garmin Connect shares with Google Health, once a day, without a Garmin key.</p>
        </div>
      </div>
      <div className={`mt-5 flex items-center gap-2 rounded-control px-3 py-2.5 text-sm ${connected ? "bg-primary-soft text-primary" : "bg-canvas text-muted"}`}>
        {connected ? <CheckCircle2 size={16} /> : <HeartPulse size={16} />}
        <span className="font-medium">{connected ? "Connected" : "Not connected"}</span>
      </div>

      {connected ? (
        <>
          <dl className="mt-5 grid gap-3 sm:grid-cols-2">
            <Item label="Last successful sync" value={lastSync ?? "Not synced yet"} />
            <Item label="Oldest data" value={stored.since ?? "Nothing stored yet"} />
            <Item label="Days with health data" value={stored.days.toLocaleString("en")} />
            <Item label="Activities" value={stored.activities.toLocaleString("en")} />
          </dl>
          {reached && lastSync && <p className="mt-3 text-xs leading-5 text-muted">Importing the past year, checked back to {reached}.</p>}
        </>
      ) : (
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted">
          <li>In the Garmin Connect app&apos;s settings, turn on sharing with <Strong>Health Connect</Strong> (Android) or <Strong>Apple Health</Strong> (iPhone).</li>
          <li>Install the <Strong>Google Health</Strong> app, which is not the same as Google Fit, and set it up with your Google account.</li>
          <li>In Google Health, open <Strong>Connections</Strong>, then <Strong>Partner apps</Strong>. Let it read your sleep, heart rate, exercise and steps.</li>
          <li>On its Today page, pull down to sync. When last night&apos;s sleep appears, connect here with the same Google account.</li>
        </ol>
      )}
      <p className="mt-4 text-sm leading-6 text-muted">
        Sleep, resting heart rate, steps and workouts come in. HRV, sleep score, stress and Body Battery don&apos;t, so you see a recovery trend instead of a readiness score. This has been tried on Android, not yet on iPhone.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        <Button disabled={pending !== null} variant={connected ? "outline" : undefined} onClick={() => change("POST")}>
          {pending === "connect" ? "Opening Google…" : connected ? "Connect again" : "Connect Google Health"}
        </Button>
        {connected && (
          <>
            <Button variant="outline" disabled={pending !== null} aria-busy={pending === "import"} onClick={() => importYear(true)}>
              {pending === "import" ? "Importing…" : "Import the past year again"}
            </Button>
            <Button variant="outline" disabled={pending !== null} onClick={() => change("DELETE")}>Disconnect</Button>
          </>
        )}
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">
        {APP_NAME} can only read, and only these three kinds of data. Google may warn that it has not reviewed the app. Disconnecting withdraws the access.
      </p>
      {message && <p role="status" className="mt-4 rounded-control bg-primary-soft px-3 py-2 text-sm text-primary">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
    </section>
  );
}

const Strong = ({ children }: { children: string }) => <strong className="font-semibold text-ink">{children}</strong>;

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-control border border-line bg-canvas p-3.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-sm font-semibold">{value}</dd>
    </div>
  );
}
