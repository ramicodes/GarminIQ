"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/site";

const MAX_RATE_LIMIT_WAITS = 3;

interface HistoryResponse {
  complete?: boolean;
  error?: string;
}

export function GarminSyncStatus({
  lastSync,
  keyExpiry,
  stored,
  history,
  retentionDays,
  gaps,
}: {
  lastSync: string | null;
  keyExpiry: string | null;
  stored: { since: string | null; days: number; activities: number; records: number };
  /** `reached` is the oldest day an unfinished import has covered, or null when none is pending. */
  history: { full: boolean; reached: string | null };
  /** Null keeps everything. */
  retentionDays: number | null;
  gaps: Array<{ source: string; days: number }>;
}) {
  const router = useRouter();
  const stopRequested = useRef(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const pending = history.reached !== null;
  const period = retentionDays === 365 ? "past year" : `past ${retentionDays} days`;
  const startLabel = retentionDays === null
    ? (history.full ? (pending ? "Continue full history" : "Full history imported") : "Import full history")
    : (pending ? "Continue import" : `Import the ${period}`);

  async function importHistory(startOver: boolean) {
    stopRequested.current = false;
    setRunning(true);
    setError("");
    try {
      let done = false;
      let full = startOver;
      let limited = 0;
      while (!done && !stopRequested.current) {
        const response = await fetch(`/api/garmin/history${full ? "?full=1" : ""}`, { method: "POST" });
        const result = await response.json() as HistoryResponse;
        if (response.status === 429 && limited < MAX_RATE_LIMIT_WAITS) {
          limited += 1;
          full = false; // Progress is saved, so continue rather than start over.
          setWaiting(true);
          for (let second = 0; second < 60 && !stopRequested.current; second += 1) {
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }
          setWaiting(false);
          continue;
        }
        if (!response.ok) {
          setError(result.error ?? "Garmin history could not be imported.");
          return;
        }
        full = false;
        limited = 0;
        done = result.complete === true;
        router.refresh();
      }
    } catch {
      setError(`Could not reach ${APP_NAME}. Progress so far is saved.`);
    } finally {
      setWaiting(false);
      setRunning(false);
      router.refresh();
    }
  }

  return (
    <section className="mt-5 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
      <h2 className="text-base font-semibold">Sync status</h2>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        <Item label="Last successful sync" value={lastSync ?? "Not synced yet"} />
        <Item label="API key expires" value={keyExpiry ?? "Unknown"} />
        <Item
          label="Failed Garmin requests"
          value={gaps.length ? gaps.map((gap) => `${gap.source}: ${gap.days} days`).join(", ") : "None recorded"}
        />
      </dl>
      {gaps.length > 0 && (
        <p className="mt-3 text-xs leading-5 text-muted">
          Garmin returned an error for these days. Daily sync retries each a few times.
        </p>
      )}
      <p className="mt-3 text-xs leading-5 text-muted">
        Nights without sleep or HRV readings, such as when the watch was not worn, are not counted as failures.
      </p>
      <div className="mt-5 border-t border-line pt-5">
        <h3 className="text-sm font-semibold">Your stored history</h3>
        <p className="mt-1 text-sm leading-6 text-muted">
          {retentionDays === null
            ? `Everything imported stays in ${APP_NAME}'s own database until you delete it, even if Garmin later removes it.`
            : `You chose to keep the ${period}. Older data is deleted once a day; you can change this under Your data.`}
        </p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <Item label="Oldest data" value={stored.since ?? "Nothing stored yet"} />
          <Item label="Days with health data" value={stored.days.toLocaleString("en")} />
          <Item label="Activities" value={stored.activities.toLocaleString("en")} />
          <Item label="Original Garmin records kept" value={stored.records.toLocaleString("en")} />
        </dl>
        {pending && (
          <p className="mt-3 text-xs leading-5 text-muted" aria-live="polite">
            {waiting
              ? "Garmin asked for a pause. The import continues in about a minute."
              : `Import in progress, checked back to ${history.reached}.`}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => importHistory(retentionDays === null ? !history.full : !pending)} disabled={running || (history.full && !pending)} aria-busy={running}>
            {running ? "Importing…" : startLabel}
          </Button>
          {history.full && !pending && !running && (
            <Button variant="outline" onClick={() => importHistory(true)}>Check again</Button>
          )}
          {running && <Button variant="outline" onClick={() => { stopRequested.current = true; }}>Pause</Button>}
        </div>
        <p className="mt-3 text-xs leading-5 text-muted">
          {retentionDays === null ? "Works back to the oldest data Garmin still has, which can take several minutes." : "Works back to the oldest day you chose to keep."} Progress is saved, and daily sync continues it if you leave.
        </p>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
    </section>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-sm font-semibold">{value}</dd>
    </div>
  );
}
