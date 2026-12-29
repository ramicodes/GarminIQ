"use client";

import { useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/site";

interface SyncResponse {
  metricsProcessed?: number;
  activitiesProcessed?: number;
  warnings?: string[];
  error?: string;
}

export function GarminSyncButton({ connected }: { connected: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function sync() {
    setPending(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/garmin/sync", { method: "POST" });
      const result = await response.json() as SyncResponse;
      if (!response.ok) {
        setError(result.error ?? "Garmin data could not be synced.");
        return;
      }

      const metrics = result.metricsProcessed ?? 0;
      const activities = result.activitiesProcessed ?? 0;
      if (result.warnings?.length) {
        setMessage(`Partial sync: ${metrics} daily records and ${activities} activities imported. Some Garmin data sources were unavailable.`);
      } else if (metrics === 0 && activities === 0) {
        setMessage("Garmin returned no recent records. No values were filled in.");
      } else {
        setMessage(`Sync complete: ${metrics} daily records and ${activities} activities imported.`);
      }
      router.refresh();
    } catch {
      setError(`Could not reach ${APP_NAME}. Check your connection and try again.`);
    } finally {
      setPending(false);
    }
  }

  if (!connected) {
    return (
      <a href="/dashboard/settings" className="inline-flex h-9 items-center rounded-lg bg-teal px-3 text-xs font-medium text-white transition-colors hover:bg-[#075956]">
        Connect Garmin
      </a>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" onClick={sync} disabled={pending} aria-busy={pending}>
        {pending ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />}
        <span className="hidden sm:inline">{pending ? "Syncing…" : "Sync data"}</span>
        <span className="sm:hidden">{pending ? "Syncing" : "Sync"}</span>
      </Button>
      {(message || error) && (
        <p role={error ? "alert" : "status"} className={`max-w-72 text-right text-[11px] leading-4 ${error ? "text-danger" : "text-muted"}`}>
          {error || message}
        </p>
      )}
    </div>
  );
}
