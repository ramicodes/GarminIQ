import { TodayView } from "@/components/dashboard/views/today";
import { signedInViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const viewer = await signedInViewer();
  return viewer && <TodayView viewer={viewer} />;
}
