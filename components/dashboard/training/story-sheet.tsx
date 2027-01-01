"use client";

import { Download, Share2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useIsDemo } from "@/components/dashboard/app-link";
import { drawStory, STORY_COLORS, STORY_HEIGHT, STORY_LAYOUTS, STORY_WIDTH, type StoryColor, type StoryLayout } from "@/components/dashboard/training/story-image";
import { formatKm, type RunningYear } from "@/lib/running-years";

/** Makes the picture in the browser. Nothing is uploaded; the person decides where it goes. */
export function StorySheet({ years, year, today, onClose }: { years: RunningYear[]; year: number; today: string; onClose: () => void }) {
  const demo = useIsDemo();
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [layout, setLayout] = useState<StoryLayout>("total");
  const [color, setColor] = useState<StoryColor>("night");
  // Made ahead of the tap, because phones only open the share menu directly after one.
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  useEffect(() => {
    let current = true;
    setFile(null);
    setProblem(null);
    // Each picture gets its own canvas, so quick changes can't mix two of them.
    const next = document.createElement("canvas");
    void drawStory(next, { years, year, today, layout, color, sample: demo }).then(() => {
      if (!current || !canvas.current) return;
      canvas.current.width = STORY_WIDTH;
      canvas.current.height = STORY_HEIGHT;
      canvas.current.getContext("2d")?.drawImage(next, 0, 0);
      next.toBlob((blob) => {
        if (!current) return;
        if (blob) setFile(new File([blob], `running-${year}.png`, { type: "image/png" }));
        else setProblem("The picture couldn't be made. Close this and try again.");
      }, "image/png");
    });
    return () => { current = false; };
  }, [color, demo, layout, today, year, years]);

  const canShare = file !== null && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

  async function share() {
    if (!file) return;
    setProblem(null);
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      // Closing the share menu also ends up here and is not a problem.
      if (!(error instanceof DOMException && error.name === "AbortError")) setProblem("The share menu didn't open. Save the picture and post it from your photos instead.");
    }
  }

  function save() {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  const button = "flex flex-1 items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-semibold disabled:opacity-50";
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby="story-title"
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className="min-h-full p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <h2 id="story-title" className="text-2xl font-semibold tracking-tight">Share your {year}</h2>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-primary-soft hover:text-ink"><X size={20} /></button>
        </div>
        <canvas
          ref={canvas}
          width={STORY_WIDTH}
          height={STORY_HEIGHT}
          role="img"
          aria-label={`Preview of the picture: ${formatKm(years.find((item) => item.year === year)?.km ?? 0)} run in ${year}`}
          className="mx-auto mt-4 block h-[46dvh] w-auto rounded-2xl border border-line sm:h-[56dvh]"
        />
        <Choice label="Layout" options={STORY_LAYOUTS} value={layout} onChange={setLayout} />
        <Choice label="Colors" options={(Object.keys(STORY_COLORS) as StoryColor[]).map((key) => ({ key, label: STORY_COLORS[key].label }))} value={color} onChange={setColor} />
        <div className="mt-5 flex gap-3">
          {canShare && <button type="button" onClick={share} className={`${button} bg-ink text-canvas`}><Share2 size={17} aria-hidden="true" /> Share</button>}
          <button type="button" onClick={save} disabled={!file} className={`${button} ${canShare ? "border border-line hover:border-ink" : "bg-ink text-canvas"}`}><Download size={17} aria-hidden="true" /> Save picture</button>
        </div>
        <p className="mt-3 text-xs leading-5 text-muted" role="status">
          {problem ?? (canShare
            ? "On your phone, choose Instagram in the menu that opens, then Story. If it isn't listed, save the picture and add it from your photos."
            : "This browser can't open a share menu. Save the picture, or open this page on your phone to share it to Instagram.")}
        </p>
      </div>
    </dialog>
  );
}

function Choice<Key extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<{ key: Key; label: string }>; value: Key; onChange: (key: Key) => void }) {
  return (
    <div role="group" aria-label={label} className="mt-4 flex gap-1 rounded-full bg-canvas/70 p-1">
      {options.map((option) => (
        <button key={option.key} type="button" aria-pressed={value === option.key} onClick={() => onChange(option.key)} className={`flex-1 rounded-full px-3 py-2 text-sm font-medium transition-colors ${value === option.key ? "bg-ink text-canvas" : "text-muted hover:text-ink"}`}>{option.label}</button>
      ))}
    </div>
  );
}
