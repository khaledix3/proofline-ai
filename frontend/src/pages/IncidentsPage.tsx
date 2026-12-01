import { useState } from "react";
import { SourceFilter } from "../components/SourceFilter";
import { labels, short } from "../format";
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
