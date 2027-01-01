import { CalendarView } from "@/components/dashboard/views/calendar";
import { demoViewer } from "@/lib/demo/viewer";

export const dynamic = "force-dynamic";

export default function DemoCalendarPage(props: { searchParams: Promise<{ d?: string | string[] }> }) {
  return <CalendarView viewer={demoViewer()} {...props} />;
}
