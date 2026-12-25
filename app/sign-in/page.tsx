import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { AuthForm } from "@/components/auth/auth-form";
import { authOptions } from "@/lib/auth";
import { isPublicRegistrationEnabled } from "@/lib/registration";

export default async function SignInPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.id) redirect("/dashboard");
  return <AuthForm mode="sign-in" registrationEnabled={isPublicRegistrationEnabled()} />;
}
