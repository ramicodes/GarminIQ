"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { APP_HOST, APP_NAME } from "@/lib/site";

/** Shown to the owner only. */
export function InvitePeople({ invitations }: { invitations: Array<{ email: string; joined: boolean }> }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function change(method: "POST" | "DELETE", email: string) {
    setPending(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/invitations", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Nothing was changed. Try again.");
        return false;
      }
      setMessage(method === "POST" ? `${email} can now join at ${APP_HOST}/sign-in with Continue with Google. ${APP_NAME} sends no email, so tell them yourself.` : `${email} can no longer join.`);
      router.refresh();
      return true;
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (await change("POST", String(new FormData(form).get("email") ?? "").trim().toLowerCase())) form.reset();
  }

  return (
    <section id="invite" className="mt-5 scroll-mt-24 panel p-5 sm:p-8">
      <h2 className="text-xl font-semibold tracking-tight">Invite people</h2>
      <p className="mt-2 text-sm leading-6 text-muted">
        Sign-ups stay closed to everyone else. Enter the email of the person&apos;s Google account. They see only their own data, and you can&apos;t see theirs in the app.
      </p>
      <form onSubmit={invite} className="mt-4 flex flex-wrap items-end gap-2">
        <label className="block min-w-0 flex-1 text-sm font-medium">
          Email
          <input required name="email" type="email" maxLength={254} autoComplete="off" className="mt-1.5 block h-10 w-full rounded-control border border-line bg-surface px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
        </label>
        <Button type="submit" disabled={pending}>Invite</Button>
      </form>
      {invitations.length > 0 && (
        <ul className="mt-4 divide-y divide-line text-sm">
          {invitations.map(({ email, joined }) => (
            <li key={email} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <span className="min-w-0 break-all font-medium">{email}</span>
              {joined ? <span className="text-muted">Joined</span> : (
                <Button size="sm" variant="outline" disabled={pending} aria-label={`Remove the invitation for ${email}`} onClick={() => change("DELETE", email)}>Remove</Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {message && <p role="status" className="mt-4 rounded-control bg-primary-soft px-3 py-2 text-sm text-primary">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
    </section>
  );
}
