import { GuideView } from "@/components/dashboard/views/guide";
import { demoViewer } from "@/lib/demo/viewer";

export const dynamic = "force-dynamic";

export default function DemoMetricGuidePage() {
  return <GuideView viewer={demoViewer()} />;
}
