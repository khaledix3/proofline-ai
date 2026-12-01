import { SourceFilter } from "../components/SourceFilter";
import { tr } from "../i18n";
import type { Run } from "../types";
import { Loading, Notice } from "../ui";
import { RunsTable } from "./RunsTable";

const metrics: [string, string][] = [
  ["Source records", "source_count"],
  ["Accepted", "accepted_count"],
  ["Rejected", "rejected_count"],
  ["Raw duplicate rejections", "duplicate_count"],
];

export function RunsPage({
  runs,
  sourceKind,
  setSourceKind,
  offset,
  setOffset,
  inspect,
}: {
  runs: {
    data: { items: Run[]; total?: number } | null;
    error: string | null;
    loading: boolean;
  };
  sourceKind: string;
  setSourceKind: (value: string) => void;
  offset: number;
  setOffset: (value: number) => void;
  inspect: (id: string) => void;
}) {
  return (
    <>
      <div className="filters toolbar">
        <SourceFilter
          value={sourceKind}
          onChange={(value) => {
            setSourceKind(value);
            setOffset(0);
          }}
        />
      </div>
      <div className="metrics">
        {metrics.map(([label, key]) => (
          <div className="metric" key={key}>
            <span>{tr(label)}</span>
            <strong>
              {runs.data
                ? runs.data.items
                    .reduce((sum, run) => sum + run.counts[key], 0)
                    .toLocaleString()
                : "—"}
            </strong>
            <small>
              {tr("Loaded run page ·")}
              {runs.data?.items.length ?? "—"}
              {tr("runs")}
            </small>
          </div>
        ))}
      </div>
      {runs.loading && <Loading text={tr("Loading pipeline runs…")} />}
      {runs.error && <Notice error>{runs.error}</Notice>}
      {runs.data && (
        <RunsTable
          rows={runs.data.items}
          total={runs.data.total}
          inspect={inspect}
        />
      )}
      <div className="pager">
        <button
          disabled={!offset || runs.loading}
          onClick={() => setOffset(offset - 20)}
        >
          {tr("Previous runs")}
        </button>
        <span>
          {tr("Page")}
          {offset / 20 + 1}
        </span>
        <button
          disabled={
            runs.loading || !runs.data || offset + 20 >= (runs.data.total ?? 0)
          }
          onClick={() => setOffset(offset + 20)}
        >
          {tr("Next runs")}
        </button>
      </div>
    </>
  );
}
