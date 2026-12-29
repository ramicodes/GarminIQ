import { Activity, Bike, Dumbbell, Footprints, Mountain, Waves } from "lucide-react";
import type { Sport } from "@/lib/training";

export const SPORT_STYLE: Record<Sport, { text: string; bar: string; icon: typeof Activity }> = {
  run: { text: "text-move", bar: "bg-move", icon: Footprints },
  swim: { text: "text-ready", bar: "bg-ready", icon: Waves },
  ride: { text: "text-primary", bar: "bg-primary", icon: Bike },
  strength: { text: "text-heart", bar: "bg-heart", icon: Dumbbell },
  walk: { text: "text-walk", bar: "bg-walk", icon: Mountain },
  other: { text: "text-muted", bar: "bg-muted", icon: Activity },
};

export function SportIcon({ sport, size = 18 }: { sport: Sport; size?: number }) {
  const { icon: Icon, text } = SPORT_STYLE[sport];
  return (
    <span className={`relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl ${text}`} aria-hidden="true">
      <span className="absolute inset-0 bg-current opacity-15" />
      <Icon size={size} />
    </span>
  );
}
