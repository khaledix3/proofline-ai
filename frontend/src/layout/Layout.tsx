import type { ReactNode } from "react";
import { tr, type Language } from "../i18n";
import { Badge, Icon } from "../ui";
import type { View } from "../router";

const nav: [View, string][] = [
  ["Incidents", "incident"],
  ["Runs", "runs"],
  ["Saved audits", "replay"],
  ["Data Health", "health"],
  ["Reliability Lab", "shield"],
];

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
          {nav.map(([label, icon]) => (
            <button
              className={view === label ? "active" : ""}
              aria-current={view === label ? "page" : undefined}
              key={label}
              onClick={() => navigate(label)}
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
          <h1 className="topbar-title">
            {view === "Incidents"
              ? tr("Investigation workspace")
              : view === "Runs"
                ? tr("Pipeline overview")
                : tr(view)}
          </h1>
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
