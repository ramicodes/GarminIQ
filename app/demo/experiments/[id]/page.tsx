import { ExperimentView } from "@/components/dashboard/views/experiment";
import { demoViewer } from "@/lib/demo/viewer";

export const dynamic = "force-dynamic";

export default function DemoExperimentPage(props: { params: Promise<{ id: string }> }) {
  return <ExperimentView viewer={demoViewer()} {...props} />;
}
