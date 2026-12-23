import { useState } from "react";

export type Theme = "auto" | "light" | "dark";
const KEY = "fm.theme";

/** Theme preference. "auto" follows the system; the other two set
 * data-theme on <html>, which index.css turns into a color-scheme. */
export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    const t = document.documentElement.dataset.theme;
    return t === "light" || t === "dark" ? t : "auto";
  });

  function apply(next: Theme) {
    setTheme(next);
    if (next === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;
    try {
      if (next === "auto") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next);
    } catch {
      // Storage blocked: the choice lasts until reload.
    }
  }

  return [theme, apply];
}
