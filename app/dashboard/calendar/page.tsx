import { CalendarView } from "@/components/dashboard/views/calendar";
import { signedInViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function CalendarPage(props: { searchParams: Promise<{ d?: string | string[] }> }) {
  const viewer = await signedInViewer();
  return viewer && <CalendarView viewer={viewer} {...props} />;
}
