import { TrendsView } from "@/components/dashboard/views/trends";
import { signedInViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function HealthTrendsPage(props: { searchParams: Promise<{ m?: string | string[]; r?: string | string[] }> }) {
  const viewer = await signedInViewer();
  return viewer && <TrendsView viewer={viewer} {...props} />;
}
