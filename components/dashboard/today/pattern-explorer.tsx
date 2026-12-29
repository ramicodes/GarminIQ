"use client";

import { useState } from "react";
import type { Mood } from "@/components/visual/backdrop";
import { SIGNAL_TEXT } from "@/components/visual/range-bar";
import { MIN_PAIRS, type Relationship } from "@/lib/relationships";

const signed = (value: number, digits = 1) => `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(digits)}`;
const outcomeName = (item: Relationship) => (item.outcome === "hrvMs" ? "HRV" : "Resting heart rate");
const outcomeUnit = (item: Relationship) => (item.outcome === "hrvMs" ? "ms" : "bpm");

function finding(item: Relationship) {
  if (item.verdict === "not-enough-data") return "Not enough days yet.";
  if (item.verdict === "no-clear-link") return "No clear link.";
  const name = item.outcome === "hrvMs" ? "HRV" : "resting heart rate";
  const days = item.predictor === "trainingMinutes" ? "heavier training" : "longer sleep";
  return `Your ${name} tends to be ${(item.correlation ?? 0) > 0 ? "higher" : "lower"} after ${days}.`;
}

function detail(item: Relationship) {
  if (item.verdict === "not-enough-data") return `This needs at least ${MIN_PAIRS} days with both readings. You have ${item.pairs}.`;
  if (item.verdict === "no-clear-link") return "The differences on the right are small enough to be chance.";
  return `A ${item.verdict} link across ${item.pairs} of your days. It does not show what caused it.`;
}

export function PatternExplorer({ relationships }: { relationships: Relationship[] }) {
  const [predictor, setPredictor] = useState<Relationship["predictor"]>("trainingMinutes");
  const shown = relationships.filter((item) => item.predictor === predictor);
  return (
    <section className="panel p-5 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">What moves with your recovery</h2>
          <p className="mt-1 text-sm text-muted">Each day compared with the month around it, over up to a year.</p>
        </div>
        <div role="group" aria-label="Choose what to compare" className="flex rounded-full bg-canvas/70 p-1">
          {([["trainingMinutes", "Training"], ["sleepDurationMin", "Sleep"]] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={predictor === key}
              onClick={() => setPredictor(key)}
              className={`rounded-full px-5 py-2 text-sm font-medium transition-colors ${predictor === key ? "bg-ink text-canvas" : "text-muted hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-7 grid gap-8 lg:grid-cols-2 lg:gap-12">
        {shown.map((item) => <Pattern key={item.id} item={item} />)}
      </div>
    </section>
  );
}

function Pattern({ item }: { item: Relationship }) {
  const color: Mood = item.outcome === "hrvMs" ? "heart" : "ready";
  const labels = item.predictor === "trainingMinutes" ? ["Lighter", "Typical", "Heavier"] : ["Shorter", "Typical", "Longer"];
  const largest = Math.max(1, ...(item.groups ?? []).map((group) => Math.abs(group.value)));
  const unclear = item.verdict === "no-clear-link";
  return (
    <div className="grid content-start gap-5 sm:grid-cols-[1fr_1.15fr]">
      <div>
        <div className="text-xs font-medium text-muted">{item.title}</div>
        <p className="mt-2 text-xl font-semibold leading-snug tracking-tight">{finding(item)}</p>
        <p className="mt-2 text-sm leading-6 text-muted">{detail(item)}</p>
        {item.correlation !== null && item.interval && (
          <details className="mt-2 text-xs leading-5 text-muted">
            <summary className="cursor-pointer font-medium text-primary">How strong is it?</summary>
            <p className="mt-1 tabular-nums">
              Strength {signed(item.correlation, 2)}, likely between {signed(item.interval[0], 2)} and {signed(item.interval[1], 2)}. It runs from −1 to +1, and 0 means no link.
            </p>
          </details>
        )}
      </div>
      {item.groups && (
        <figure>
          <div className={`relative grid h-44 grid-cols-3 gap-3 ${SIGNAL_TEXT[color]}`} style={{ opacity: unclear ? 0.5 : 1 }}>
            <span className="absolute inset-x-0 top-1/2 h-px bg-muted/50" />
            {item.groups.map((group, index) => {
              const size = (Math.abs(group.value) / largest) * 36;
              const up = group.value >= 0;
              return (
                <div key={labels[index]} className="relative">
                  <span
                    className={`absolute inset-x-1 bg-current ${up ? "bottom-1/2 rounded-t-xl" : "top-1/2 rounded-b-xl"}`}
                    style={{ height: `${Math.max(1, size)}%` }}
                  />
                  <span className="absolute inset-x-0 text-center text-sm font-semibold tabular-nums text-ink" style={up ? { bottom: `${52 + size}%` } : { top: `${52 + size}%` }}>
                    {Math.abs(group.value) < 0.05 ? "0" : signed(group.value)}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="mt-1 grid grid-cols-3 gap-3 text-center text-xs text-muted">
            {item.groups.map((group, index) => <span key={labels[index]}><span className="block font-medium text-ink">{labels[index]}</span>{group.days} days</span>)}
          </div>
          <figcaption className="mt-2 text-center text-xs text-muted">{outcomeName(item)} against that month&apos;s usual, in {outcomeUnit(item)}</figcaption>
        </figure>
      )}
    </div>
  );
}
