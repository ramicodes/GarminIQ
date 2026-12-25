"use client";

import { FormEvent, useState } from "react";
import { CheckCircle2, Eye, EyeOff, Watch } from "lucide-react";
import { Button } from "@/components/ui/button";

export function GarminConnectionForm({
  connected,
  expiresAt,
}: {
  connected: boolean;
  expiresAt: string | null;
}) {
  const [isConnected, setIsConnected] = useState(connected);
  const [showKey, setShowKey] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [tokenExpiry, setTokenExpiry] = useState(expiresAt);

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    const form = event.currentTarget;
    const apiKey = String(new FormData(form).get("apiKey") ?? "");
    try {
      const response = await fetch("/api/garmin/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey }),
      });
      const result = await response.json() as { connected?: boolean; error?: string; accessTokenExpiresAt?: string | null };
      if (!response.ok) {
        setError(result.error ?? "Could not connect Garmin.");
        return;
      }
      form.reset();
      setIsConnected(Boolean(result.connected));
      setTokenExpiry(result.accessTokenExpiresAt ?? null);
      setMessage("Garmin Personal API is connected. Your API key was not retained.");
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
      setTokenExpiry(null);
      setMessage("Garmin access token removed.");
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-teal-soft text-teal"><Watch size={19} /></span>
        <div>
          <h2 className="text-base font-semibold">Garmin Personal API</h2>
          <p className="mt-1 text-sm leading-5 text-muted">
            Connect a Garmin-issued Personal API key to this GarminIQ account.
          </p>
        </div>
      </div>
      <div className={`mt-5 flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm ${
        isConnected ? "bg-teal-soft text-teal" : "bg-canvas text-muted"
      }`}>
        {isConnected ? <CheckCircle2 size={16} /> : <Watch size={16} />}
        <span className="font-medium">{isConnected ? "Connected" : "Not connected"}</span>
        {isConnected && tokenExpiry && (
          <span className="ml-auto text-xs">Token expires {new Date(tokenExpiry).toLocaleDateString()}</span>
        )}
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
              className="h-10 w-full rounded-lg border border-line px-3 pr-11 text-sm outline-none focus:border-teal focus:ring-2 focus:ring-teal/20"
              placeholder="Paste your Garmin-issued API key"
            />
            <button type="button" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? "Hide API key" : "Show API key"} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted hover:text-teal">
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </span>
        </label>
        <p className="mt-2 text-xs leading-5 text-muted">
          The key is sent to Garmin to exchange for an access token; GarminIQ does not store the key. The returned token is encrypted at rest.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>{pending ? "Connecting…" : isConnected ? "Replace API key" : "Connect Garmin"}</Button>
          {isConnected && <Button type="button" variant="outline" disabled={pending} onClick={disconnect}>Disconnect</Button>}
        </div>
      </form>

      {message && <p role="status" className="mt-4 rounded-lg bg-teal-soft px-3 py-2 text-sm text-teal">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="mt-5 border-t border-line pt-4 text-xs leading-5 text-muted">
        <p>To create a key, open Garmin Connect account settings and enable Personal API access. Availability may depend on Garmin account/program access.</p>
        <a href="https://developer.garmin.com/gc-developer-program/" target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-teal hover:underline">
          Garmin Developer Program documentation
        </a>
      </div>
    </section>
  );
}
