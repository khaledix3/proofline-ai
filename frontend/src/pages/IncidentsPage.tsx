import { useState } from "react";
import { SourceFilter } from "../components/SourceFilter";
import { labels, runLabel, short } from "../format";
import { tr } from "../i18n";
import type { IncidentType, Run } from "../types";
import { Intro } from "../components/Intro";
import { TryYourData } from "../components/TryYourData";
import { IncidentBrowser } from "./IncidentBrowser";

export function IncidentsPage({
  runs,
  runId,
  setRunId,
  sourceKind,
  setSourceKind,
  revision,
  savedAudits,
  onUploaded,
}: {
  runs: Run[] | undefined;
  runId: string;
  setRunId: (id: string) => void;
  sourceKind: string;
  setSourceKind: (value: string) => void;
  revision: number;
  savedAudits: boolean;
  onUploaded: (runId: string) => void;
}) {
  const [type, setType] = useState("");
  return (
    <>
      {!savedAudits && <Intro />}
      {!savedAudits && <TryYourData onChecked={onUploaded} />}
      <details className="filter-box">
        <summary>{tr("Filter the list")}</summary>
        <div className="filters toolbar">
          <SourceFilter
            value={sourceKind}
            onChange={(value) => {
              setSourceKind(value);
              setRunId("");
            }}
          />
          <label className="field">
            {tr("File")}
            <select
              value={runId}
              onChange={(event) => setRunId(event.target.value)}
            >
              <option value="">{tr("All files")}</option>
              {runId && !runs?.some((run) => run.id === runId) && (
                <option value={runId}>{short(runId)}</option>
              )}
              {runs?.map((run) => (
                <option value={run.id} key={run.id}>
                  {runLabel(run)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {tr("Problem type")}
            <select
              value={type}
              onChange={(event) => setType(event.target.value)}
            >
              <option value="">{tr("All problems")}</option>
              {(Object.keys(labels) as IncidentType[]).map((key) => (
                <option key={key} value={key}>
                  {labels[key]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </details>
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
