import { TrainingView } from "@/components/dashboard/views/training";
import { signedInViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function TrainingPage() {
  const viewer = await signedInViewer();
  return viewer && <TrainingView viewer={viewer} />;
}
