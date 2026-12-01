import type { ReactNode } from "react";
import { tr, type Language } from "../i18n";
import { Badge, Icon } from "../ui";
import type { View } from "../router";
import { getTheme, setTheme, type Theme } from "../theme";
import { useState } from "react";

const mainNav: [View, string, string][] = [
  ["Incidents", "incident", "Problems found"],
  ["Runs", "runs", "Data uploads"],
];
const advancedNav: [View, string, string][] = [
  ["Saved audits", "replay", "Saved audits"],
  ["Data Health", "health", "Data Health"],
  ["Reliability Lab", "shield", "Reliability Lab"],
];
export const viewTitle = (view: View) =>
  [...mainNav, ...advancedNav].find(([key]) => key === view)?.[2] ?? view;

export function Layout({
  view,
  navigate,
  language,
  onLanguage,
  connection,
  onRefresh,
  children,
}: {
  view: View;
  navigate: (view: View) => void;
  language: Language;
  onLanguage: (value: Language) => void;
  connection: "ok" | "error" | "pending";
  onRefresh: () => void;
  children: ReactNode;
}) {
  const [theme, updateTheme] = useState<Theme>(getTheme());
  return (
    <div className="app-shell" dir={language === "ar" ? "rtl" : "ltr"}>
      <aside className="sidebar">
        <a
          className="brand"
          href="#/incidents"
          onClick={(event) => {
            event.preventDefault();
            navigate("Incidents");
          }}
        >
          <span className="brand-mark">
            <Icon name="trace" size={24} />
          </span>
          <span>
            ProofLine <b>AI</b>
            <small>{tr("DATA RELIABILITY WORKSPACE")}</small>
          </span>
        </a>
        <nav aria-label={tr("Main navigation")}>
          {mainNav.map(([key, icon, label]) => (
            <button
              className={view === key ? "active" : ""}
              aria-current={view === key ? "page" : undefined}
              key={key}
              onClick={() => navigate(key)}
            >
              <Icon name={icon} />
              {tr(label)}
            </button>
          ))}
          <span className="nav-group">{tr("Advanced")}</span>
          {advancedNav.map(([key, icon, label]) => (
            <button
              className={`secondary-nav ${view === key ? "active" : ""}`}
              aria-current={view === key ? "page" : undefined}
              key={key}
              onClick={() => navigate(key)}
            >
              <Icon name={icon} />
              {tr(label)}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <Icon name="shield" />
          <strong>{tr("Evidence before action")}</strong>
          <p>{tr("Inspect real observations. Simulate corrections safely.")}</p>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <h1 className="topbar-title">{tr(viewTitle(view))}</h1>
          <div className="top-actions">
            <Badge
              tone={
                connection === "ok"
                  ? "green"
                  : connection === "error"
                    ? "red"
                    : "neutral"
              }
            >
              {connection === "ok"
                ? tr("Backend connected")
                : connection === "error"
                  ? tr("Backend unavailable")
                  : tr("Connecting…")}
            </Badge>
            <label className="language-switch">
              <span className="sr-only">{tr("Language")}</span>
              <select
                aria-label={tr("Language")}
                value={language}
                onChange={(event) => onLanguage(event.target.value as Language)}
              >
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </select>
            </label>
            <button
              className="icon-button"
              aria-label={tr(theme === "dark" ? "Switch to light mode" : "Switch to dark mode")}
              title={tr(theme === "dark" ? "Switch to light mode" : "Switch to dark mode")}
              onClick={() => {
                const next: Theme = theme === "dark" ? "light" : "dark";
                setTheme(next);
                updateTheme(next);
              }}
            >
              {theme === "dark" ? "☀" : "☾"}
            </button>
            <button
              className="icon-button"
              aria-label={tr("Refresh backend data")}
              title={tr("Refresh")}
              onClick={onRefresh}
            >
              <Icon name="refresh" />
            </button>
          </div>
        </header>
        <div className="page">{children}</div>
      </main>
    </div>
  );
}
