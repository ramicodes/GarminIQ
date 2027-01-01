import { ExperimentsView } from "@/components/dashboard/views/experiments";
import { signedInViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export default async function ExperimentsPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await signedInViewer();
  return viewer && <ExperimentsView viewer={viewer} {...props} />;
}
