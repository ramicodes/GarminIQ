import { notFound } from "next/navigation";
import { AuthFrame } from "@/components/auth/auth-frame";
import { OwnerBootstrapForm } from "@/components/auth/owner-bootstrap-form";
import { getPrisma } from "@/lib/prisma";
import {
  isOwnerBootstrapTokenConfigured,
  isPublicRegistrationEnabled,
  OWNER_BOOTSTRAP_CLAIM_ID,
} from "@/lib/registration";

export const dynamic = "force-dynamic";

export default async function OwnerSetupPage() {
  if (isPublicRegistrationEnabled() || !isOwnerBootstrapTokenConfigured() || !process.env.DATABASE_URL) notFound();

  const claim = await getPrisma().ownerBootstrapClaim.findUnique({
    where: { id: OWNER_BOOTSTRAP_CLAIM_ID },
    select: { id: true },
  });
  if (claim) notFound();

  return (
    <AuthFrame>
        <h1 className="text-3xl font-semibold tracking-tight">Set up the owner account</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          This one-time setup requires the private bootstrap token configured by the project owner. Public registration stays closed.
        </p>
        <OwnerBootstrapForm />
    </AuthFrame>
  );
}
