"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useIsDemo } from "@/components/dashboard/app-link";
import { APP_NAME } from "@/lib/site";

export function AcknowledgeAlertButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const demo = useIsDemo();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function acknowledge() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/alerts/${encodeURIComponent(id)}/acknowledge`, { method: "POST" });
      // 404 means it was already closed elsewhere, so refreshing shows the right state.
      if (response.ok || response.status === 404) {
        router.refresh();
        return;
      }
      setError("Could not update this alert. Try again.");
    } catch {
      setError(`Could not reach ${APP_NAME}. Try again.`);
    }
    setPending(false);
  }

  if (demo) return null;
  return (
    <>
      <button
        type="button"
        onClick={acknowledge}
        disabled={pending}
        aria-label={`Acknowledge: ${title}`}
        className="rounded-md border border-line px-2.5 py-1.5 text-[11px] font-semibold text-primary transition-colors hover:border-primary disabled:opacity-60"
      >
        {pending ? "Saving…" : "Acknowledge"}
      </button>
      {error && <p role="alert" className="mt-1 text-[11px] text-danger">{error}</p>}
    </>
  );
}
