export type Theme = "dark" | "light";
const KEY = "proofline-theme";
let theme: Theme = "dark";
try {
  theme = localStorage.getItem(KEY) === "light" ? "light" : "dark";
} catch {
  /* Storage may be unavailable. */
}
export const getTheme = () => theme;
export function setTheme(value: Theme) {
  theme = value;
  document.documentElement.dataset.theme = value;
  try {
    localStorage.setItem(KEY, value);
  } catch {
    /* No persistence required. */
  }
}
setTheme(theme);
