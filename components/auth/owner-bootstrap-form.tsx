"use client";

import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function OwnerBootstrapForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");

    try {
      const response = await fetch("/api/auth/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bootstrapToken: String(form.get("bootstrapToken") ?? ""),
          name: String(form.get("name") ?? "").trim(),
          email,
          password,
        }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setError(result.error ?? "Owner account could not be created.");
        return;
      }

      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
        callbackUrl: "/dashboard",
      });
      if (result?.error) {
        router.replace("/sign-in?ownerSetup=complete");
        return;
      }
      router.replace(result?.url ?? "/dashboard");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" className="mt-7 space-y-4" onSubmit={submit}>
      <label className="block text-sm font-medium">
        One-time setup token
        <input
          required
          minLength={32}
          maxLength={256}
          autoComplete="off"
          name="bootstrapToken"
          type="password"
          className="mt-1.5 h-12 w-full rounded-control border border-line bg-canvas/50 px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </label>
      <label className="block text-sm font-medium">
        Name <span className="text-muted">(optional)</span>
        <input
          autoComplete="name"
          maxLength={80}
          name="name"
          className="mt-1.5 h-12 w-full rounded-control border border-line bg-canvas/50 px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </label>
      <label className="block text-sm font-medium">
        Email
        <input
          required
          autoComplete="email"
          maxLength={254}
          name="email"
          type="email"
          className="mt-1.5 h-12 w-full rounded-control border border-line bg-canvas/50 px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input
          required
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          name="password"
          type="password"
          className="mt-1.5 h-12 w-full rounded-control border border-line bg-canvas/50 px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
        <span className="mt-1 block text-xs text-muted">At least 12 characters.</span>
      </label>
      {error && <p role="alert" className="rounded-control border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Please wait…" : "Create owner account"}
      </Button>
    </form>
  );
}
