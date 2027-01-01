import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { AuthForm } from "@/components/auth/auth-form";
import { authOptions } from "@/lib/auth";
import { googleCredentials } from "@/lib/google-sign-in";
import { isPublicRegistrationEnabled } from "@/lib/registration";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const session = await getServerSession(authOptions);
  if (session?.user?.id) redirect("/dashboard");
  const { error } = await searchParams;
  return (
    <AuthForm
      mode="sign-in"
      registrationEnabled={isPublicRegistrationEnabled()}
      googleEnabled={Boolean(googleCredentials())}
      returnError={typeof error === "string" ? error : undefined}
    />
  );
}
