"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

interface HistoryResponse {
  complete?: boolean;
  error?: string;
}

export function GarminSyncStatus({
  lastSync,
  keyExpiry,
  history,
  gaps,
}: {
  lastSync: string | null;
  keyExpiry: string | null;
  history: { importedDays: number; totalDays: number };
  gaps: Array<{ source: string; days: number }>;
}) {
  const router = useRouter();
  const stopRequested = useRef(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const complete = history.importedDays >= history.totalDays;

  async function importHistory() {
    stopRequested.current = false;
    setRunning(true);
    setError("");
    try {
      let done = false;
      while (!done && !stopRequested.current) {
        const response = await fetch("/api/garmin/history", { method: "POST" });
        const result = await response.json() as HistoryResponse;
        if (!response.ok) {
          setError(result.error ?? "Garmin history could not be imported.");
          return;
        }
        done = result.complete === true;
        router.refresh();
      }
    } catch {
      setError("Could not reach GarminIQ. Progress so far is saved.");
    } finally {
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
        <Item label="Past year imported" value={`${history.importedDays} of ${history.totalDays} days`} />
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
      {!complete && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={importHistory} disabled={running} aria-busy={running}>
            {running ? "Importing…" : "Import past year"}
          </Button>
          {running && <Button variant="outline" onClick={() => { stopRequested.current = true; }}>Pause</Button>}
          <span className="text-xs text-muted">Daily sync also continues this. Progress is saved as it goes.</span>
        </div>
      )}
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
