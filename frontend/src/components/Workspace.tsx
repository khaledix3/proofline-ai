import { useEffect, useRef, useState } from "react";
import { setOpenIncident } from "../assistantContext";
import { decodeLineage } from "../api";
import { date, human, labels, short } from "../format";
import { useResource } from "../hooks";
import { tr } from "../i18n";
import type { Incident } from "../types";
import { Badge, Loading, Notice } from "../ui";
import { BusinessImpactView } from "./BusinessImpactView";
import { EvidenceView } from "./EvidenceView";
import { InvestigationView } from "./InvestigationView";
import { LineageView } from "./LineageView";
import { PlainExplainer } from "./PlainExplainer";
import { ReplayView } from "./ReplayView";
import { SourceView } from "./SourceView";

/**
 * Three tabs instead of five:
 *  - Overview      = evidence + business impact (what happened, what it costs)
 *  - Lineage       = where it came from
 *  - Fix & Replay  = investigation report + safe simulated recovery
 */
export type Tab = "Overview" | "Lineage" | "Fix & Replay";
const tabs: Tab[] = ["Overview", "Lineage", "Fix & Replay"];
const tabLabels: Record<Tab, string> = {
  Overview: "What happened",
  Lineage: "Where it came from",
  "Fix & Replay": "Fix it safely",
};

export function Workspace({
  incident,
  startTab,
}: {
  incident: Incident;
  startTab: Tab;
}) {
  const [tab, setTab] = useState<Tab>(startTab);
  useEffect(() => {
    setOpenIncident(incident.id);
    return () => setOpenIncident(null);
  }, [incident.id]);
  const [wholeRun, setWholeRun] = useState(false);
  const replayRef = useRef<HTMLDivElement>(null);
  const trace = useResource(`/incidents/${incident.id}/lineage`, decodeLineage);
  const runTrace = useResource(
    wholeRun ? `/pipeline-runs/${incident.run_id}/lineage` : null,
    decodeLineage,
  );
  const selected = wholeRun ? runTrace : trace;
  const scoped =
    selected.data &&
    selected.data.scope.run_id === incident.run_id &&
    (wholeRun || selected.data.scope.incident_id === incident.id);
  const incidentTrace =
    trace.data &&
    trace.data.scope.run_id === incident.run_id &&
    trace.data.scope.incident_id === incident.id
      ? trace.data
      : null;
  return (
    <section className="workspace">
      <header className="case-header">
        <div>
          <h2>{labels[incident.incident_type]}</h2>
          <p title={`${tr("Run")}${short(incident.run_id)}`}>
            {tr("Found on")} {date(incident.detected_at)}
          </p>
        </div>
        <Badge tone="amber">
          {incident.affected_count}{" "}
          {tr(incident.affected_count === 1 ? "order" : "orders")}
        </Badge>
      </header>
      <div
        className="tabs"
        role="tablist"
        aria-label={tr("Incident inspection")}
      >
        {tabs.map((item) => (
          <button
            key={item}
            role="tab"
            aria-selected={tab === item}
            onClick={() => setTab(item)}
          >
            {tr(tabLabels[item])}
          </button>
        ))}
      </div>
      <div className="tab-content" role="tabpanel">
        {tab === "Overview" && (
          <div className="stack">
            <PlainExplainer incident={incident} />
            <details className="disclosure technical">
              <summary>{tr("Technical details")}</summary>
              <div className="stack">
                <EvidenceView incident={incident} />
                {trace.loading && <Loading />}
                {trace.error && <Notice error>{trace.error}</Notice>}
                {incidentTrace && (
                  <div className="evidence-summary">
                    <p>
                      {tr("Evidence completeness:")}{" "}
                      <strong>
                        {human(incidentTrace.summary.evidence_completeness)}
                      </strong>
                    </p>
                    {incidentTrace.evidence_gaps.map((gap, index) => (
                      <Notice key={index}>
                        {human(gap.code)}
                        {gap.raw_order_id !== undefined
                          ? ` · raw #${gap.raw_order_id}`
                          : ""}
                      </Notice>
                    ))}
                  </div>
                )}
                <BusinessImpactView
                  incident={incident}
                  lineage={() => setTab("Lineage")}
                />
                {trace.data && trace.data.scope.run_id === incident.run_id && (
                  <details className="disclosure">
                    <summary>{tr("Source details")}</summary>
                    <SourceView source={trace.data.run.source} />
                  </details>
                )}
              </div>
            </details>
          </div>
        )}
        {tab === "Lineage" && (
          <>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={wholeRun}
                onChange={(event) => setWholeRun(event.target.checked)}
              />
              {tr("Include all records in this run")}
            </label>
            {selected.loading && <Loading />}
            {selected.error && <Notice error>{selected.error}</Notice>}
            {selected.data && !scoped && (
              <Notice error>
                {tr("Lineage response belongs to a different scope.")}
              </Notice>
            )}
            {scoped && selected.data && (
              <LineageView
                key={
                  wholeRun
                    ? `run:${incident.run_id}`
                    : `incident:${incident.id}`
                }
                trace={selected.data}
              />
            )}
          </>
        )}
        {tab === "Fix & Replay" && (
          <div className="stack">
            <InvestigationView
              incident={incident}
              onAudit={() =>
                replayRef.current?.scrollIntoView?.({ behavior: "smooth" })
              }
            />
            <div ref={replayRef}>
              <ReplayView incident={incident} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
