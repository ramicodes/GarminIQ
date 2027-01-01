import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthFrame } from "@/components/auth/auth-frame";
import { authOptions } from "@/lib/auth";
import { googleCredentials } from "@/lib/google-sign-in";
import { isPublicRegistrationEnabled } from "@/lib/registration";

export default async function RegisterPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.id) redirect("/dashboard");
  if (!isPublicRegistrationEnabled()) {
    return (
      <AuthFrame>
        <h1 className="text-3xl font-semibold tracking-tight">Registration is closed</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          New accounts are not being accepted right now. You can look around with made-up data, or run your own copy with your Garmin data.
        </p>
        <a href="/demo" className="mt-6 flex h-12 items-center justify-center rounded-full bg-primary text-base font-semibold text-on-primary">Try the demo</a>
        <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm font-semibold text-primary">
          <a href="/demo/setup" className="hover:underline">Use your own data</a>
          <a href="/sign-in" className="hover:underline">I have an account</a>
        </div>
      </AuthFrame>
    );
  }
  return <AuthForm mode="register" googleEnabled={Boolean(googleCredentials())} />;
}
