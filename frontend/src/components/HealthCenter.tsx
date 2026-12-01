import { useState } from "react";
import { useResource } from "../hooks";
import {
  decodeDataHealth,
  decodeComparison,
  type HealthRun,
} from "../analytics";
import { tr } from "../i18n";
import { human, short, date, runLabel } from "../format";
import { Loading, Notice, Empty } from "../ui";
const metricValue = (value: unknown) =>
  typeof value === "number" ? value.toLocaleString() : tr("Unavailable");
export function HealthCenter({
  sourceKind,
  revision,
  inspect,
}: {
  sourceKind: string;
  revision: number;
  inspect: (id: string) => void;
}) {
  const [offset, setOffset] = useState(0),
    [first, setFirst] = useState(""),
    [second, setSecond] = useState(""),
    [pair, setPair] = useState<string | null>(null);
  const result = useResource(
    `/data-health?limit=20&offset=${offset}${sourceKind ? `&source_kind=${sourceKind}` : ""}`,
    decodeDataHealth,
    revision,
  );
  const comparison = useResource(pair, decodeComparison, revision);
  const rows = result.data?.items ?? [];
  const rate = (r: HealthRun) => r.acceptance_percentage;
  return (
    <section className="health-center">
      <Notice>
        {tr(
          "Actual persisted records. Duplicates in raw data are already included in rejected records. Controlled runs do not measure production reliability.",
        )}
      </Notice>
      {result.loading && <Loading />}
      {result.error && <Notice error>{result.error}</Notice>}
      {result.data && (
        <>
          <div className="metrics analytics-metrics">
            {[
              "run_count",
              "source_count",
              "processed_record_count",
              "accepted_count",
              "rejected_count",
              "duplicate_count",
              "validation_failure_count",
              "acceptance_percentage",
              "rejection_percentage",
              "missing_downstream_record_count",
              "duplicate_output_excess_count",
              "schema_drift_incident_count",
              "schema_monitoring_run_count",
              "late_arriving_record_count",
              "lateness_monitoring_run_count",
            ].map((k) => (
              <div className="metric" key={k}>
                <span>{human(k)}</span>
                <strong>
                  {metricValue(result.data!.summary[k])}
                  {k.endsWith("percentage") &&
                  typeof result.data!.summary[k] === "number"
                    ? "%"
                    : ""}
                </strong>
              </div>
            ))}
          </div>
          <Notice>
            {tr(
              "Unmonitored lateness is unknown, not zero. Schema incident counts measure saved incidents, not affected records.",
            )}
          </Notice>
          <section className="panel">
            <h2>{tr("Observed run history")}</h2>
            <p>
              {tr(
                "Actual run observations only; no estimated dates or historical detection latency.",
              )}
            </p>
            {result.data.history.status !== "available" ? (
              <Empty title={tr("Insufficient history")}>
                {tr("At least two recorded runs are required for a trend.")}
              </Empty>
            ) : (
              <>
                <svg
                  className="health-chart"
                  viewBox="0 0 640 160"
                  role="img"
                  aria-label={tr("Acceptance percentage by recorded run")}
                >
                  <line
                    x1="15"
                    y1="140"
                    x2="625"
                    y2="140"
                    stroke="currentColor"
                  />
                  {result.data.history.points.map((r, i, all) =>
                    rate(r) !== null ? (
                      <g key={r.id}>
                        <title>
                          {short(r.id)}: {rate(r)}%
                        </title>
                        <rect
                          x={20 + (i * 600) / all.length}
                          y={140 - rate(r)! * 1.2}
                          width={Math.max(2, 500 / all.length)}
                          height={rate(r)! * 1.2}
                          fill="#4cae9d"
                        />
                        <text
                          x={20 + (i * 600) / all.length}
                          y="155"
                          fontSize="9"
                        >
                          {i + 1}
                        </text>
                      </g>
                    ) : null,
                  )}
                </svg>
                <p>
                  {tr(
                    "Chart follows the chronological table; missing rates are omitted.",
                  )}
                </p>
              </>
            )}
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Run",
                      "Started",
                      "Status",
                      "Accepted",
                      "Rejected",
                      "Acceptance percentage",
                    ].map((k) => (
                      <th key={k}>{tr(k)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.data.history.points.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <button onClick={() => inspect(r.id)}>
                          {short(r.id)}
                        </button>
                      </td>
                      <td>{date(r.started_at)}</td>
                      <td>{human(r.status)}</td>
                      <td>{r.counts.accepted_count}</td>
                      <td>{r.counts.rejected_count}</td>
                      <td>{metricValue(r.acceptance_percentage)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel">
            <h2>{tr("Historical incident observations")}</h2>
            {result.data.history.status === "available" && (
              <>
                <svg
                  className="health-chart"
                  viewBox="0 0 640 160"
                  role="img"
                  aria-label={tr("Stored incidents per recorded run")}
                >
                  {[
                    "MISSING_RECORDS",
                    "DUPLICATE_RECORDS",
                    "SCHEMA_DRIFT",
                    "LATE_ARRIVING_DATA",
                  ].map((kind, k) => {
                    const points = result.data!.history.points;
                    const max = Math.max(
                      1,
                      ...points.map((r) => r.incidents.length),
                    );
                    return (
                      <polyline
                        key={kind}
                        fill="none"
                        stroke={["#d77b30", "#6c75ce", "#369d86", "#cf5680"][k]}
                        strokeWidth="2"
                        points={points
                          .map(
                            (r, i) =>
                              `${20 + (i * 600) / Math.max(1, points.length - 1)},${140 - (r.incidents.filter((x) => x.incident_type === kind).length / max) * 120}`,
                          )
                          .join(" ")}
                      />
                    );
                  })}
                </svg>
                <p>
                  {tr(
                    "Trend colors: missing, duplicate, schema drift, late arrival.",
                  )}
                </p>
              </>
            )}
            {result.data.history.status !== "available" ? (
              <p>{tr("Insufficient history")}</p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{tr("Run")}</th>
                      <th>{tr("Missing records")}</th>
                      <th>{tr("Duplicate records")}</th>
                      <th>{tr("Schema drift")}</th>
                      <th>{tr("Late-arriving data")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.data.history.points.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <bdi>{short(r.id)}</bdi>
                        </td>
                        {[
                          "MISSING_RECORDS",
                          "DUPLICATE_RECORDS",
                          "SCHEMA_DRIFT",
                          "LATE_ARRIVING_DATA",
                        ].map((kind) => (
                          <td key={kind}>
                            {
                              r.incidents.filter(
                                (i) => i.incident_type === kind,
                              ).length
                            }
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p>
              {tr(
                "Saved detection-time incidents per actual run, not a continuous production time series.",
              )}
            </p>
          </section>
          <section className="panel">
            <h2>{tr("Incident breakdown")}</h2>
            <div className="metrics">
              {Object.entries(result.data.summary.incident_breakdown ?? {}).map(
                ([k, v]) => (
                  <div className="metric" key={k}>
                    <span>{human(k)}</span>
                    <strong>{v}</strong>
                  </div>
                ),
              )}
            </div>
          </section>
          <section className="panel">
            <h2>{tr("Compare recorded runs")}</h2>
            <p>
              {tr(
                "Descriptive comparison does not establish a cause or equivalent monitoring policies.",
              )}
            </p>
            <div className="filters">
              {[first, second].map((v, i) => (
                <label className="field" key={i}>
                  {tr(i ? "Comparison run" : "Selected run")}
                  <select
                    value={v}
                    onChange={(e) => {
                      (i ? setSecond : setFirst)(e.target.value);
                      setPair(null);
                    }}
                  >
                    <option value="">{tr("Select a run")}</option>
                    {rows.map((r) => (
                      <option key={r.id} value={r.id}>
                        {runLabel(r)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <button
                disabled={!first || !second || first === second}
                onClick={() =>
                  setPair(
                    `/data-health/compare?run_id=${first}&against_run_id=${second}`,
                  )
                }
              >
                {tr("Compare")}
              </button>
            </div>
            {comparison.loading && <Loading />}
            {comparison.error && <Notice error>{comparison.error}</Notice>}
            {comparison.data && (
              <>
                <Notice>
                  {tr(
                    comparison.data.same_verified_source_subset
                      ? "Same recorded source subset; policies may differ."
                      : "Different source subsets: descriptive comparison only.",
                  )}
                </Notice>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>{tr("Recorded metric")}</th>
                        <th>{tr("First minus second")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(
                        comparison.data.delta_first_minus_second,
                      ).map(([k, v]) => (
                        <tr key={k}>
                          <td>{human(k)}</td>
                          <td dir="ltr">{metricValue(v)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
          <div className="pager">
            <button
              disabled={!offset}
              onClick={() => {
                setOffset(offset - 20);
                setFirst("");
                setSecond("");
                setPair(null);
              }}
            >
              {tr("Previous runs")}
            </button>
            <span>
              {rows.length} / {result.data.total}
            </span>
            <button
              disabled={offset + 20 >= result.data.total}
              onClick={() => {
                setOffset(offset + 20);
                setFirst("");
                setSecond("");
                setPair(null);
              }}
            >
              {tr("Next runs")}
            </button>
          </div>
          {!rows.length && (
            <Empty title={tr("No runs")}>
              {tr("No saved observations match this source filter.")}
            </Empty>
          )}
        </>
      )}
    </section>
  );
}
