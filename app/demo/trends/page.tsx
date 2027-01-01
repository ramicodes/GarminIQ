import { TrendsView } from "@/components/dashboard/views/trends";
import { demoViewer } from "@/lib/demo/viewer";

export const dynamic = "force-dynamic";

export default function DemoHealthTrendsPage(props: { searchParams: Promise<{ m?: string | string[]; r?: string | string[] }> }) {
  return <TrendsView viewer={demoViewer()} {...props} />;
}
