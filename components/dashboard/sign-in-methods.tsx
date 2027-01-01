"use client";

import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/site";

const NOTICES: Record<string, { text: string; good?: boolean }> = {
  added: { text: "Google is added. You can now use it to sign in.", good: true },
  taken: { text: `That Google account already opens another ${APP_NAME} account, so nothing was changed.` },
  failed: { text: "Google could not be added. Try again." },
};

export function SignInMethods({
  email,
  hasPassword,
  google,
  googleAvailable,
  notice,
}: {
  email: string;
  hasPassword: boolean;
  /** The Google account that is added, if any. */
  google: { email: string | null } | null;
  googleAvailable: boolean;
  notice?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState("");
  const shown = removed ? { text: "Google is removed. Sign in with your email and password.", good: true } : notice ? NOTICES[notice] : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/account/google", {
        method: google ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setError(result.error ?? "Nothing was changed. Try again.");
        return;
      }
      if (!google) {
        await signIn("google", { callbackUrl: "/dashboard/settings?google=added#sign-in" }, { prompt: "select_account" });
        return;
      }
      setOpen(false);
      setRemoved(true);
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="sign-in" className="mt-5 scroll-mt-24 panel p-5 sm:p-8">
      <h2 className="text-xl font-semibold tracking-tight">How you sign in</h2>
      {shown && (
        <p role="status" className={`mt-3 rounded-control px-3 py-2 text-sm ${shown.good ? "bg-primary-soft text-primary" : "bg-danger-soft text-danger"}`}>{shown.text}</p>
      )}
      <dl className="mt-4 divide-y divide-line text-sm">
        {hasPassword && (
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
            <dt className="font-semibold">Email and password</dt>
            <dd className="break-all text-muted">{email}</dd>
          </div>
        )}
        {(google || googleAvailable) && (
          <div className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <dt className="font-semibold">Google</dt>
              <dd className="break-all text-muted">{google ? google.email ?? "Added" : "Not added"}</dd>
            </div>
            {hasPassword && (
              <dd className="mt-2">
                {open ? (
                  <form onSubmit={submit}>
                    <label className="block font-medium">
                      Enter your {APP_NAME} password to {google ? "remove" : "add"} Google
                      <input required autoFocus name="password" type="password" autoComplete="current-password" maxLength={128} className="mt-1.5 block h-10 w-full rounded-control border border-line bg-surface px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:max-w-sm" />
                    </label>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button type="submit" disabled={pending}>{pending ? "Please wait…" : google ? "Remove Google" : "Continue to Google"}</Button>
                      <Button variant="outline" disabled={pending} onClick={() => { setOpen(false); setError(""); }}>Cancel</Button>
                    </div>
                  </form>
                ) : (
                  <Button variant="outline" onClick={() => { setOpen(true); setRemoved(false); }}>{google ? "Remove Google…" : "Add Google…"}</Button>
                )}
              </dd>
            )}
          </div>
        )}
      </dl>
      {error && <p role="alert" className="mt-3 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      <p className="mt-3 text-sm leading-6 text-muted">
        {googleAvailable && "Google only confirms who you are. It gives no access to your mail or files, and your health data is not sent to it. "}
        Signing in is separate from your Garmin key, which only lets {APP_NAME} read your Garmin data.
      </p>
    </section>
  );
}
