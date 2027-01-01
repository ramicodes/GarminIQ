import { TodayView } from "@/components/dashboard/views/today";
import { DEMO_NAME } from "@/lib/demo/data";
import { demoViewer } from "@/lib/demo/viewer";

export const dynamic = "force-dynamic";

export default function DemoTodayPage() {
  return <TodayView viewer={demoViewer()} greeting={`${DEMO_NAME}'s day`} />;
}
