import { TrainingView } from "@/components/dashboard/views/training";
import { demoViewer } from "@/lib/demo/viewer";

export const dynamic = "force-dynamic";

export default function DemoTrainingPage() {
  return <TrainingView viewer={demoViewer()} />;
}
