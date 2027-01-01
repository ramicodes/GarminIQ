import { WeeklyView } from "@/components/dashboard/views/weekly";
import { signedInViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function WeeklySummaryPage(props: { searchParams: Promise<{ week?: string | string[] }> }) {
  const viewer = await signedInViewer();
  return viewer && <WeeklyView viewer={viewer} {...props} />;
}
