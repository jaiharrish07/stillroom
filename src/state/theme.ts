import type { Preferences } from "@/lib/domain/types";

type Theme = Preferences["theme"];
const KEY = "stillroom:theme";

/** Runs before first paint. The choice is mirrored in localStorage only to avoid a flash. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${KEY}")}catch(e){}
if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
document.documentElement.dataset.theme=t})()`;

const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)");

/** Applies a theme and follows the system while set to "system". Returns a cleanup. */
export function applyTheme(theme: Theme): () => void {
  localStorage.setItem(KEY, theme);
  const media = systemDark();
  const apply = () => {
    const resolved = theme === "system" ? (media.matches ? "dark" : "light") : theme;
    document.documentElement.dataset.theme = resolved;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved === "dark" ? "#221f2e" : "#e3dfe6");
  };
  apply();
  media.addEventListener("change", apply);
  return () => media.removeEventListener("change", apply);
}
