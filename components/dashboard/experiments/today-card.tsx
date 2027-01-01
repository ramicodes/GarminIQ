"use client";

import { AppLink, useIsDemo } from "@/components/dashboard/app-link";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { pill, sendExperiment } from "@/components/dashboard/experiments/request";

export interface TodayExperiment { id: string; change: string; day: number; days: number; kept: boolean | null; date: string; notes: string[] }

/** The daily check-in on Today while an experiment runs, and a way in when none does. */
export function TodayCard({ experiment }: { experiment: TodayExperiment | null }) {
  const router = useRouter();
  const demo = useIsDemo();
  const [kept, setKept] = useState(experiment?.kept ?? null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  if (!experiment) {
    return (
      <AppLink href="/dashboard/experiments" className="lift panel flex items-center justify-between gap-4 p-5 sm:px-8">
        <span><span className="block text-lg font-semibold tracking-tight">Changed something lately?</span><span className="mt-0.5 block text-sm text-muted">See whether it worked, against your own history.</span></span>
        <ArrowRight size={20} aria-hidden="true" className="shrink-0 text-primary" />
      </AppLink>
    );
  }
  async function save(next: boolean) {
    const before = kept;
    setKept(next);
    if (demo) return;
    setPending(true);
    setError("");
    const result = await sendExperiment(`/${experiment!.id}`, "PUT", { date: experiment!.date, kept: next, notes: experiment!.notes });
    setPending(false);
    if (result.error) {
      setKept(before);
      setError(result.error);
    } else router.refresh();
  }
  return (
    <section aria-label="Today's check-in" className="panel flex flex-wrap items-center justify-between gap-4 p-5 sm:px-8">
      <div className="min-w-0 flex-1 basis-60">
        <AppLink href="/dashboard/experiments" className="break-words text-lg font-semibold tracking-tight hover:underline">{experiment.change}</AppLink>
        <p className="mt-0.5 text-sm text-muted">Day {experiment.day} of {experiment.days}. {kept === null ? "Did you keep to it today?" : demo ? "In the demo, check-ins aren't saved." : "Checked in for today."}</p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {[true, false].map((value) => (
          <button key={String(value)} type="button" disabled={pending} aria-pressed={kept === value} onClick={() => save(value)} className={`${pill} border ${kept === value ? "border-ink bg-ink text-canvas" : "border-line hover:bg-primary-soft"}`}>{value ? "Yes" : "Not today"}</button>
        ))}
      </div>
      {error && <p role="alert" className="w-full text-sm text-danger">{error}</p>}
    </section>
  );
}
