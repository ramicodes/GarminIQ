import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { AuthForm } from "@/components/auth/auth-form";
import { authOptions } from "@/lib/auth";
import { isPublicRegistrationEnabled } from "@/lib/registration";
import { APP_NAME } from "@/lib/site";

export default async function RegisterPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.id) redirect("/dashboard");
  if (!isPublicRegistrationEnabled()) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
        <section className="w-full max-w-[420px] rounded-card border border-line bg-surface p-7 shadow-card sm:p-9">
          <Link href="/" className="text-sm font-bold text-ink">{APP_NAME}</Link>
          <h1 className="mt-8 text-2xl font-semibold tracking-tight">Registration is closed</h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            New accounts are not being accepted right now. If you already have an account, sign in to continue.
          </p>
          <a href="/sign-in" className="mt-6 inline-flex font-semibold text-primary hover:underline">Go to sign in</a>
        </section>
      </main>
    );
  }
  return <AuthForm mode="register" />;
}
