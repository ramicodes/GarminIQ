import { GuideView } from "@/components/dashboard/views/guide";
import { signedInViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function MetricGuidePage() {
  const viewer = await signedInViewer();
  return viewer && <GuideView viewer={viewer} />;
}
