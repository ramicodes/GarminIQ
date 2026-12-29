"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Activity, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/site";

export function AuthForm({
  mode,
  registrationEnabled = true,
}: {
  mode: "sign-in" | "register";
  registrationEnabled?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const isRegister = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");

    try {
      if (isRegister) {
        const response = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: String(form.get("name") ?? "").trim(),
            email,
            password,
          }),
        });
        if (!response.ok) {
          const result = await response.json() as { error?: string };
          setError(result.error ?? "Could not create your account.");
          return;
        }
      }

      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
        callbackUrl: "/dashboard",
      });
      if (result?.error) {
        setError(isRegister ? "Account created, but sign-in failed. Please sign in with your new account." : "Email or password is incorrect.");
        if (isRegister) router.push("/sign-in");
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
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <section className="w-full max-w-[420px] rounded-card border border-line bg-surface p-7 shadow-card sm:p-9">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-ink">
          <span className="grid size-9 place-items-center rounded-control bg-primary-soft text-primary"><Activity size={19} /></span>
          {APP_NAME}
        </Link>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">{isRegister ? "Create your account" : "Welcome back"}</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          {isRegister ? "Use your own account to keep your health data private." : "Sign in to see your personal health dashboard."}
        </p>
        <form className="mt-7 space-y-4" onSubmit={submit}>
          {isRegister && (
            <label className="block text-sm font-medium">
              Name <span className="text-muted">(optional)</span>
              <input
                autoComplete="name"
                name="name"
                maxLength={80}
                className="mt-1.5 h-10 w-full rounded-control border border-line px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </label>
          )}
          <label className="block text-sm font-medium">
            Email
            <input
              required
              autoComplete="email"
              name="email"
              type="email"
              maxLength={254}
              className="mt-1.5 h-10 w-full rounded-control border border-line px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </label>
          <label className="block text-sm font-medium">
            Password
            <span className="relative mt-1.5 block">
              <input
                required
                autoComplete={isRegister ? "new-password" : "current-password"}
                name="password"
                type={showPassword ? "text" : "password"}
                minLength={isRegister ? 12 : undefined}
                maxLength={128}
                className="h-10 w-full rounded-control border border-line px-3 pr-11 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((value) => !value)}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted hover:text-primary"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
            {isRegister && <span className="mt-1 block text-xs text-muted">At least 12 characters.</span>}
          </label>
          {error && <p role="alert" className="rounded-control border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">
          {isRegister ? (
            <>
              Already have an account?{" "}
              <a className="font-semibold text-primary hover:underline" href="/sign-in">Sign in</a>
            </>
          ) : registrationEnabled ? (
            <>
              New to {APP_NAME}?{" "}
              <a className="font-semibold text-primary hover:underline" href="/register">Create an account</a>
            </>
          ) : null}
        </p>
        <p className="mt-6 border-t border-line pt-4 text-xs leading-5 text-muted">
          Garmin Connect API credentials are separate from your {APP_NAME} sign-in.
        </p>
      </section>
    </main>
  );
}
