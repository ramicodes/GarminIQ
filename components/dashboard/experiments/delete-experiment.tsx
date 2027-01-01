"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useIsDemo } from "@/components/dashboard/app-link";
import { pill, sendExperiment } from "@/components/dashboard/experiments/request";

/** Asks once more, because an experiment and its check-ins cannot be brought back. */
export function DeleteExperiment({ id }: { id: string }) {
  const router = useRouter();
  const demo = useIsDemo();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function remove() {
    setPending(true);
    const result = await sendExperiment(`/${id}`, "DELETE");
    if (result.error) {
      setError(result.error);
      setPending(false);
      return;
    }
    router.push("/dashboard/experiments");
    router.refresh();
  }
  if (demo) return null;
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className={`${pill} text-muted hover:text-ink`}>Delete</button>;
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span className="text-sm">Delete it and its check-ins for good?</span>
      <button type="button" disabled={pending} onClick={remove} className={`${pill} bg-danger text-surface`}>Delete</button>
      <button type="button" onClick={() => setAsking(false)} className={`${pill} border border-line hover:bg-primary-soft`}>Cancel</button>
      {error && <p role="alert" className="w-full text-sm text-danger">{error}</p>}
    </div>
  );
}
