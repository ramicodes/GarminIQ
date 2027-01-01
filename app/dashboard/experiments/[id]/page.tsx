import { ExperimentView } from "@/components/dashboard/views/experiment";
import { signedInViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function ExperimentPage(props: { params: Promise<{ id: string }> }) {
  const viewer = await signedInViewer();
  return viewer && <ExperimentView viewer={viewer} {...props} />;
}
