import { WeeklyView } from "@/components/dashboard/views/weekly";
import { demoViewer } from "@/lib/demo/viewer";

export const dynamic = "force-dynamic";

export default function DemoWeeklySummaryPage(props: { searchParams: Promise<{ week?: string | string[] }> }) {
  return <WeeklyView viewer={demoViewer()} {...props} />;
}
