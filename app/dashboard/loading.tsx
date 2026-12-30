/** Shown at once when a page is opened, while its readings load. */
export default function LoadingPage() {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">Loading</span>
      <div className="h-14 w-full max-w-xl animate-pulse rounded-card bg-line/50" />
      <div className="h-5 w-full max-w-sm animate-pulse rounded-full bg-line/40" />
      <div className="panel h-[420px] animate-pulse" />
    </div>
  );
}
