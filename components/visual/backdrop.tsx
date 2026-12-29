"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Aura } from "@/components/visual/aura";

export type Mood = "ready" | "sleep" | "heart" | "move";

const COLORS: Record<Mood, readonly [string, string, string]> = {
  ready: ["primary", "ready", "sleep"],
  sleep: ["sleep", "primary", "heart"],
  heart: ["heart", "sleep", "primary"],
  move: ["move", "heart", "primary"],
};

const MoodContext = createContext<(mood: Mood) => void>(() => {});

/** Tints the moving background while a page or a selected signal is showing. */
export function useMood(mood: Mood) {
  const setMood = useContext(MoodContext);
  useEffect(() => setMood(mood), [mood, setMood]);
}

export function SetMood({ mood }: { mood: Mood }) {
  useMood(mood);
  return null;
}

export function Backdrop({ children }: { children: React.ReactNode }) {
  const [mood, setMood] = useState<Mood>("ready");
  const field = useMemo(() => <Aura colors={COLORS[mood]} className="fixed inset-0 -z-10 h-full w-full" />, [mood]);
  return (
    <MoodContext.Provider value={setMood}>
      {field}
      {children}
    </MoodContext.Provider>
  );
}
