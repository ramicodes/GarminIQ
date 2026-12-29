import type { Config } from "tailwindcss";

/** Colours are CSS variables so that light and dark share one set of names. Values are in app/globals.css. */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;
const tokens = (...names: string[]) => Object.fromEntries(names.map((name) => [name, token(name)]));

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: tokens(
        "ink", "muted", "canvas", "surface", "line",
        "primary", "primary-soft", "primary-mid", "primary-border", "on-primary",
        "ready", "sleep", "heart", "move", "walk",
        "info", "info-soft", "warning", "warning-soft", "danger", "danger-soft",
      ),
      borderRadius: { card: "24px", control: "12px" },
      boxShadow: { card: "var(--shadow-card)" },
      fontFamily: { sans: ["var(--font-geist)", "ui-sans-serif", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};

export default config;
