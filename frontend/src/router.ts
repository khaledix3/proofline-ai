import { useEffect, useState } from "react";

/** Top-level views. Each maps to a hash URL so links and the back button work. */
export const views = [
  "Incidents",
  "Runs",
  "Saved audits",
  "Data Health",
  "Reliability Lab",
] as const;
export type View = (typeof views)[number];

const slugs: Record<View, string> = {
  Incidents: "incidents",
  Runs: "runs",
  "Saved audits": "audits",
  "Data Health": "health",
  "Reliability Lab": "lab",
};

function parse(hash: string): View {
  const slug = hash.replace(/^#\/?/, "").split("/")[0];
  return views.find((view) => slugs[view] === slug) ?? "Incidents";
}

/** Minimal hash router: no dependency, works on static hosting (Vercel). */
export function useRoute(): [View, (view: View) => void] {
  const [view, setView] = useState<View>(() => parse(window.location.hash));
  useEffect(() => {
    const sync = () => setView(parse(window.location.hash));
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const navigate = (next: View) => {
    const hash = `#/${slugs[next]}`;
    if (window.location.hash !== hash) window.location.hash = hash;
    setView(next);
  };
  return [view, navigate];
}
