import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#182526",
        muted: "#536365",
        canvas: "#f1f4f4",
        line: "#d8e1e0",
        teal: "#086b68",
        "teal-soft": "#e1f3f0",
        "teal-mid": "#b9e3dd",
        "teal-border": "#a7d6d0",
        info: "#285f86",
        "info-soft": "#eaf2f8",
        warning: "#76500f",
        "warning-soft": "#fff3dc",
        danger: "#8b3532",
        "danger-soft": "#f8eaea",
      },
      boxShadow: {
        card: "0 1px 3px rgba(24, 37, 38, 0.06), 0 4px 12px rgba(24, 37, 38, 0.035)",
      },
    },
  },
  plugins: [],
};

export default config;
