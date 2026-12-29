import { notFound } from "next/navigation";
import { OwnerBootstrapForm } from "@/components/auth/owner-bootstrap-form";
import { getPrisma } from "@/lib/prisma";
import {
  isOwnerBootstrapTokenConfigured,
  isPublicRegistrationEnabled,
  OWNER_BOOTSTRAP_CLAIM_ID,
} from "@/lib/registration";
import { APP_NAME } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function OwnerSetupPage() {
  if (isPublicRegistrationEnabled() || !isOwnerBootstrapTokenConfigured() || !process.env.DATABASE_URL) notFound();

  const claim = await getPrisma().ownerBootstrapClaim.findUnique({
    where: { id: OWNER_BOOTSTRAP_CLAIM_ID },
    select: { id: true },
  });
  if (claim) notFound();

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <section className="w-full max-w-[440px] rounded-card border border-line bg-surface p-7 shadow-card sm:p-9">
        <a href="/sign-in" className="text-sm font-bold text-ink">{APP_NAME}</a>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Set up the owner account</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          This one-time setup requires the private bootstrap token configured by the project owner. Public registration stays closed.
        </p>
        <OwnerBootstrapForm />
      </section>
    </main>
  );
}
