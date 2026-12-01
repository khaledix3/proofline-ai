import { useState } from "react";
import { SourceFilter } from "../components/SourceFilter";
import { labels, short } from "../format";
import { tr } from "../i18n";
import type { IncidentType, Run } from "../types";
import { Icon } from "../ui";
import { IncidentBrowser } from "./IncidentBrowser";

const WELCOME_KEY = "proofline-welcome-dismissed";
function welcomeDismissed() {
  try {
    return localStorage.getItem(WELCOME_KEY) === "1";
  } catch {
    return false;
  }
}

export function IncidentsPage({
  runs,
  runId,
  setRunId,
  sourceKind,
  setSourceKind,
  revision,
  savedAudits,
}: {
  runs: Run[] | undefined;
  runId: string;
  setRunId: (id: string) => void;
  sourceKind: string;
  setSourceKind: (value: string) => void;
  revision: number;
  savedAudits: boolean;
}) {
  const [type, setType] = useState("");
  const [showWelcome, setShowWelcome] = useState(() => !welcomeDismissed());
  return (
    <>
      {showWelcome && !savedAudits && (
        <section className="welcome" aria-label={tr("About ProofLine")}>
          <span className="welcome-icon">
            <Icon name="trace" size={22} />
          </span>
          <div>
            <strong>{tr("ProofLine finds silent data-pipeline failures.")}</strong>
            <ol className="steps">
              <li>{tr("Pick a problem from the list")}</li>
              <li>{tr("Read what happened in simple words")}</li>
              <li>{tr("Try a safe fix (your real data is never touched)")}</li>
            </ol>
          </div>
          <button
            className="ghost"
            aria-label={tr("Dismiss")}
            onClick={() => {
              setShowWelcome(false);
              try {
                localStorage.setItem(WELCOME_KEY, "1");
              } catch {
                /* Storage may be unavailable. */
              }
            }}
          >
            ×
          </button>
        </section>
      )}
      <div className="filters toolbar">
        <SourceFilter
          value={sourceKind}
          onChange={(value) => {
            setSourceKind(value);
            setRunId("");
          }}
        />
        <label className="field">
          {tr("Pipeline run")}
          <select value={runId} onChange={(event) => setRunId(event.target.value)}>
            <option value="">{tr("All runs")}</option>
            {runId && !runs?.some((run) => run.id === runId) && (
              <option value={runId}>{short(runId)}</option>
            )}
            {runs?.map((run) => (
              <option value={run.id} key={run.id}>
                {short(run.id)} · {run.source_name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {tr("Incident type")}
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">{tr("All incident types")}</option>
            {(Object.keys(labels) as IncidentType[]).map((key) => (
              <option key={key} value={key}>
                {labels[key]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <IncidentBrowser
        key={`${runId}:${type}:${savedAudits}:${sourceKind}`}
        sourceKind={sourceKind}
        runId={runId}
        type={type}
        revision={revision}
        startTab={savedAudits ? "Fix & Replay" : "Overview"}
      />
    </>
  );
}
