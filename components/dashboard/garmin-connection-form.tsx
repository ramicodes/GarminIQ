"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Watch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KEY_VALIDITY_DAYS } from "@/lib/garmin/status";
import { APP_NAME } from "@/lib/site";

export function GarminConnectionForm({
  connected,
}: {
  connected: boolean;
}) {
  const router = useRouter();
  const [isConnected, setIsConnected] = useState(connected);
  const [showKey, setShowKey] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    const form = event.currentTarget;
    const fields = new FormData(form);
    const apiKey = String(fields.get("apiKey") ?? "");
    const validityDays = Number(fields.get("validityDays"));
    try {
      const response = await fetch("/api/garmin/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey, validityDays }),
      });
      const result = await response.json() as { connected?: boolean; error?: string };
      if (!response.ok) {
        setError(result.error ?? "Could not connect Garmin.");
        return;
      }
      form.reset();
      setIsConnected(Boolean(result.connected));
      setMessage("Garmin is connected. Use Sync data above for your first sync; daily sync follows.");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  async function disconnect() {
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/garmin/connect", { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Could not disconnect Garmin.");
        return;
      }
      setIsConnected(false);
      setMessage("Garmin disconnected. The stored key and access token were deleted; imported data was kept.");
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="panel p-5 sm:p-8">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-control bg-primary-soft text-primary"><Watch size={19} /></span>
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Garmin Personal API</h2>
          <p className="mt-1 text-sm leading-5 text-muted">
            Connect a Garmin-issued Personal API key to this {APP_NAME} account.
          </p>
        </div>
      </div>
      <div className={`mt-5 flex items-center gap-2 rounded-control px-3 py-2.5 text-sm ${
        isConnected ? "bg-primary-soft text-primary" : "bg-canvas text-muted"
      }`}>
        {isConnected ? <CheckCircle2 size={16} /> : <Watch size={16} />}
        <span className="font-medium">{isConnected ? "Connected" : "Not connected"}</span>
      </div>

      <form className="mt-5" onSubmit={connect}>
        <label className="block text-sm font-medium">
          Garmin Personal API key
          <span className="relative mt-1.5 block">
            <input
              required
              name="apiKey"
              type={showKey ? "text" : "password"}
              autoComplete="off"
              maxLength={4096}
              className="h-10 w-full rounded-control border border-line px-3 pr-11 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              placeholder="Paste your Garmin-issued API key"
            />
            <button type="button" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? "Hide API key" : "Show API key"} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted hover:text-primary">
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </span>
        </label>
        <label className="mt-4 block text-sm font-medium">
          Key valid for
          <select
            name="validityDays"
            required
            defaultValue=""
            className="mt-1.5 h-10 w-full rounded-control border border-line bg-surface px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="" disabled>Choose the expiration you picked in Garmin</option>
            {KEY_VALIDITY_DAYS.map((days) => <option key={days} value={days}>{days === 365 ? "1 year" : `${days} days`}</option>)}
          </select>
        </label>
        <p className="mt-2 text-xs leading-5 text-muted">
          {APP_NAME} stores the key encrypted so it can sync daily, and sends it only to Garmin. Disconnecting deletes it here; you can also revoke it in Garmin Connect at any time.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>{pending ? "Connecting…" : isConnected ? "Replace API key" : "Connect Garmin"}</Button>
          {isConnected && <Button type="button" variant="outline" disabled={pending} onClick={disconnect}>Disconnect</Button>}
        </div>
      </form>

      {message && <p role="status" className="mt-4 rounded-control bg-primary-soft px-3 py-2 text-sm text-primary">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="mt-5 border-t border-line pt-4 text-xs leading-5 text-muted">
        <p>To create a key, open the Personal API Key page in Garmin Connect account settings. Garmin shows the key only once.</p>
        <a href="https://developer.garmin.com/gc-developer-program/" target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-primary hover:underline">
          Garmin Developer Program documentation
        </a>
      </div>
    </section>
  );
}
