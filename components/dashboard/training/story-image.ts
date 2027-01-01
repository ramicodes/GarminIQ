import { APP_NAME } from "@/lib/site";
import { formatKm, kmPerWeek, yearInsight, type RunningYear } from "@/lib/running-years";

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
/** Instagram covers the top and bottom of a story with its own buttons, so nothing is written there. */
const TOP = 270;
const BOTTOM = 1560;
const LEFT = 90;
const RIGHT = STORY_WIDTH - LEFT;
const MAX_YEARS = 13;

export const STORY_LAYOUTS = [{ key: "total", label: "One big number" }, { key: "years", label: "Year by year" }] as const;
export type StoryLayout = (typeof STORY_LAYOUTS)[number]["key"];

/** Fixed colours, because the picture leaves the app and can't follow its theme. */
export const STORY_COLORS = {
  night: { label: "Night", base: "#090a16", glows: ["#fbbf24", "#fb7185", "#968fff"], strength: 0.5, ink: "#f2f3fa", muted: "#b9bdd6", accent: "#fbbf24", bar: "rgba(242,243,250,0.24)" },
  sunset: { label: "Sunset", base: "#7a1f5c", glows: ["#ff9a3d", "#ff4f7b", "#5b2bd6"], strength: 0.95, ink: "#ffffff", muted: "#ffe9e2", accent: "#ffffff", bar: "rgba(255,255,255,0.36)" },
  day: { label: "Day", base: "#f7f7fb", glows: ["#fbbf24", "#fb7185", "#968fff"], strength: 0.3, ink: "#12142b", muted: "#52566f", accent: "#a85f00", bar: "rgba(18,20,43,0.18)" },
} as const;
export type StoryColor = keyof typeof STORY_COLORS;

export async function drawStory(canvas: HTMLCanvasElement, { years, year, today, layout, color, sample }: { years: readonly RunningYear[]; year: number; today: string; layout: StoryLayout; color: StoryColor; sample: boolean }) {
  const family = getComputedStyle(document.body).fontFamily;
  // A canvas silently uses another font when the page's font hasn't arrived yet.
  await Promise.all([500, 600].map((weight) => document.fonts.load(`${weight} 40px ${family}`))).catch(() => undefined);
  const context = canvas.getContext("2d");
  const chosen = years.find((item) => item.year === year);
  if (!context || !chosen) return;
  const palette = STORY_COLORS[color];
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;

  const setFont = (size: number, weight = 600) => {
    context.font = `${weight} ${size}px ${family}`;
    context.letterSpacing = `${size > 90 ? -size * 0.04 : 0}px`;
  };
  const write = (text: string, x: number, y: number, size: number, fill: string, weight = 600, align: CanvasTextAlign = "left") => {
    setFont(size, weight);
    context.textAlign = align;
    context.fillStyle = fill;
    context.fillText(text, x, y);
  };
  /** Largest size, up to a limit, at which the text fits the width. */
  const fit = (text: string, limit: number, width = RIGHT - LEFT) => {
    setFont(limit);
    return Math.min(limit, (limit * width) / context.measureText(text).width);
  };
  const paragraph = (text: string, y: number, size: number) => {
    setFont(size);
    let line = "";
    for (const word of text.split(" ")) {
      const longer = line ? `${line} ${word}` : word;
      if (context.measureText(longer).width > RIGHT - LEFT && line) {
        write(line, LEFT, y, size, palette.ink);
        y += size * 1.2;
        line = word;
      } else line = longer;
    }
    write(line, LEFT, y, size, palette.ink);
    return y;
  };

  context.fillStyle = palette.base;
  context.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  for (const [index, [x, y, radius]] of [[960, 160, 1000], [40, 1000, 900], [900, 1860, 1050]].entries()) {
    const glow = context.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, palette.glows[index]);
    glow.addColorStop(1, `${palette.glows[index]}00`);
    context.globalAlpha = palette.strength;
    context.fillStyle = glow;
    context.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  }
  context.globalAlpha = 1;

  const total = chosen.km.toLocaleString("en");
  // A distance never breaks across two lines.
  const insight = yearInsight(years, year, "me")?.replace(" km", "\u00a0km");
  if (layout === "total") {
    write(String(year), LEFT, TOP + 70, 84, palette.accent);
    const size = fit(total, 400);
    write(total, LEFT - size * 0.04, TOP + 170 + size * 0.75, size, palette.ink);
    const after = TOP + 170 + size * 0.75;
    write("kilometers run", LEFT, after + 150, 72, palette.ink, 500);
    if (insight) paragraph(insight, after + 300, 60);
    const facts = [
      [String(chosen.runs), chosen.runs === 1 ? "run" : "runs"],
      [Math.round(chosen.minutes / 60).toLocaleString("en"), "hours"],
      ...(chosen.longest?.km ? [[chosen.longest.km.toFixed(1), "km longest run"]] : []),
    ];
    facts.forEach(([value, label], index) => {
      const x = LEFT + index * 310;
      write(value, x, BOTTOM - 190, 92, palette.ink);
      write(label, x, BOTTOM - 135, 38, palette.muted, 500);
    });
  } else {
    const heading = `${formatKm(chosen.km)} in ${year}`;
    write(heading, LEFT, TOP + 90, fit(heading, 124), palette.ink);
    const from = (insight ? paragraph(insight, TOP + 190, 54) : TOP + 90) + 80;
    const shown = years.slice(-MAX_YEARS);
    const step = Math.min(96, (BOTTOM - 110 - from) / shown.length);
    const max = Math.max(1, ...shown.map(({ km }) => km));
    const text = Math.min(44, step * 0.58);
    shown.forEach((item, index) => {
      const y = from + index * step;
      const isChosen = item.year === year;
      const middle = y + step / 2 + text * 0.35;
      write(String(item.year), LEFT, middle, text, isChosen ? palette.ink : palette.muted, isChosen ? 600 : 500);
      const width = Math.max(8, (item.km / max) * 600);
      context.fillStyle = isChosen ? palette.accent : palette.bar;
      context.beginPath();
      context.roundRect(LEFT + 130, y + step * 0.14, width, step * 0.72, Math.min(16, width / 2));
      context.fill();
      write(item.km.toLocaleString("en"), LEFT + 130 + width + 22, middle, text, isChosen ? palette.ink : palette.muted, isChosen ? 600 : 500);
    });
  }

  write(APP_NAME, LEFT, BOTTOM, 44, palette.ink);
  write(sample ? "Demo with made-up data" : `${kmPerWeek(chosen, today).toFixed(1)} km a week`, RIGHT, BOTTOM, 38, palette.muted, 500, "right");
}
