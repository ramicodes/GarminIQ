export type Theme = "dark" | "light";
const KEY = "theme";

/** Runs before the first paint, so a saved light theme never flashes dark. Dark is the default. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${KEY}")==="light")document.documentElement.dataset.theme="light"}catch{}`;

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private browsing can refuse storage; the choice then lasts until the page is closed.
  }
}
