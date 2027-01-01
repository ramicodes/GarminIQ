import { ExperimentsView } from "@/components/dashboard/views/experiments";
import { demoViewer } from "@/lib/demo/viewer";

export const dynamic = "force-dynamic";

export default function DemoExperimentsPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <ExperimentsView viewer={demoViewer()} {...props} />;
}
