import { useState } from "react";
import { decodeIncidents } from "../api";
import { Workspace, type Tab } from "../components/Workspace";
import { labels } from "../format";
import { useResource } from "../hooks";
import { tr } from "../i18n";
import { Badge, Empty, Icon, Loading, Notice } from "../ui";
import { plainSummary } from "../components/PlainExplainer";

export function IncidentBrowser({
  runId,
  type,
  sourceKind,
  revision,
  startTab,
}: {
  runId: string;
  sourceKind: string;
  type: string;
  revision: number;
  startTab: Tab;
}) {
  const [offset, setOffset] = useState(0);
  const [selection, setSelection] = useState<string | null>(null);
  const query = new URLSearchParams({
    limit: "20",
    offset: String(offset),
    sort: "newest",
  });
  if (sourceKind) query.set("source_kind", sourceKind);
  if (runId) query.set("run_id", runId);
  if (type) query.set("incident_type", type);
  const rows = useResource(`/incidents?${query}`, decodeIncidents, revision);
  const validRows = rows.data?.items.filter(
    (item) =>
      (!runId || item.run_id === runId) &&
      (!type || item.incident_type === type),
  );
  const selected =
    validRows?.find((item) => item.id === selection) ?? validRows?.[0];
  return (
    <div className="incident-layout">
      <section className="incident-list">
        <div className="list-title">
          <h2>{tr("Pick a problem")}</h2>
        </div>
        {rows.loading && <Loading text={tr("Loading incidents\u2026")} />}
        {rows.error && <Notice error>{rows.error}</Notice>}
        {validRows?.length === 0 && (
          <Empty title={tr("No incidents in this scope")}>
            {tr(
              "Nothing to fix here. Try another filter, or check your own file above.",
            )}
          </Empty>
        )}
        {validRows?.map((item) => (
          <button
            className={`incident-card ${selected?.id === item.id ? "selected" : ""}`}
            key={item.id}
            onClick={() => setSelection(item.id)}
            aria-pressed={selected?.id === item.id}
          >
            <div>
              <span className={`incident-symbol ${item.incident_type}`}>
                <Icon name="incident" />
              </span>
              <Badge>
                {item.affected_count}{" "}
                {tr(item.affected_count === 1 ? "order" : "orders")}
              </Badge>
            </div>
            <strong>{labels[item.incident_type]}</strong>
            <span>{plainSummary(item.incident_type)}</span>
          </button>
        ))}
        {rows.data && (offset > 0 || rows.data.items.length >= 20) && (
          <div className="pager">
            <button
              disabled={!offset}
              onClick={() => {
                setOffset(offset - 20);
                setSelection(null);
              }}
            >
              {tr("Previous")}
            </button>
            <span>
              {tr("Page")}
              {offset / 20 + 1}
            </span>
            <button
              disabled={rows.data.items.length < 20}
              onClick={() => {
                setOffset(offset + 20);
                setSelection(null);
              }}
            >
              {tr("Next")}
            </button>
          </div>
        )}
      </section>
      {selected ? (
        <Workspace
          key={`${selected.id}:${startTab}`}
          incident={selected}
          startTab={startTab}
        />
      ) : (
        <section className="workspace">
          <Empty title={tr("Select a recorded incident")}>
            {tr(
              "Evidence, lineage, investigation, and replay stay scoped to your selected incident.",
            )}
          </Empty>
        </section>
      )}
    </div>
  );
}
