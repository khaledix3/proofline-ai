import { useState } from "react";
import { SourceView } from "../components/SourceView";
import { date, human, runLabel, short } from "../format";
import { tr } from "../i18n";
import type { Run } from "../types";
import { Badge, Empty, Icon } from "../ui";

export function RunsTable({
  rows,
  total,
  inspect,
}: {
  rows: Run[];
  total?: number;
  inspect: (id: string) => void;
}) {
  const [sourceRun, setSourceRun] = useState<string | null>(null);
  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <h2>{tr("Pipeline runs")}</h2>
          <p>
            {tr("Execution status and recorded counts \u00B7 newest first")}
          </p>
        </div>
        <Badge>
          {total ?? rows.length}
          {tr("runs")}
        </Badge>
      </div>
      {!rows.length ? (
        <Empty title={tr("No pipeline runs yet")}>
          {tr("Run your existing local pipeline to begin collecting evidence.")}
        </Empty>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{tr("Run / source")}</th>
                <th>{tr("Execution")}</th>
                <th>{tr("Raw")}</th>
                <th>{tr("Accepted")}</th>
                <th>{tr("Rejected")}</th>
                <th>{tr("Raw duplicates")}</th>
                <th>{tr("Reconciliation")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((run) => (
                <tr key={run.id}>
                  <td>
                    <strong>
                      <bdi>{runLabel({ source_name: run.source_name })}</bdi>
                    </strong>
                    {run.source && (
                      <span className="source-badge">
                        <Badge>{human(run.source.kind)}</Badge>
                      </span>
                    )}
                    <small>
                      {short(run.id)} · {date(run.started_at)}
                    </small>
                  </td>
                  <td>
                    <Badge
                      tone={
                        run.status === "completed"
                          ? "green"
                          : run.status === "failed"
                            ? "red"
                            : "blue"
                      }
                    >
                      {human(run.status)}
                    </Badge>
                    {run.error_code && <small>{human(run.error_code)}</small>}
                  </td>
                  {[
                    "source_count",
                    "accepted_count",
                    "rejected_count",
                    "duplicate_count",
                  ].map((key) => (
                    <td key={key}>{run.counts[key]}</td>
                  ))}
                  <td>
                    {run.status === "completed" ? (
                      <Badge
                        tone={
                          run.counts.source_count ===
                          run.counts.accepted_count + run.counts.rejected_count
                            ? "green"
                            : "red"
                        }
                      >
                        {run.counts.source_count ===
                        run.counts.accepted_count + run.counts.rejected_count
                          ? tr("Reconciled")
                          : tr("Mismatch")}
                      </Badge>
                    ) : (
                      "Pending"
                    )}
                  </td>
                  <td>
                    <button
                      onClick={() =>
                        setSourceRun(sourceRun === run.id ? null : run.id)
                      }
                    >
                      {tr("Source details")}
                    </button>
                    <button onClick={() => inspect(run.id)}>
                      {tr("Inspect")}
                      <Icon name="arrow" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sourceRun && (
        <SourceView source={rows.find((run) => run.id === sourceRun)?.source} />
      )}
      <p className="micro">
        {tr(
          "Duplicate count is a subset of rejected records. Completed indicates execution completion, not absence of incidents.",
        )}
      </p>
    </section>
  );
}
