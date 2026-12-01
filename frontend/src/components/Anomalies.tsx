import { useResource } from "../hooks";
import { tr } from "../i18n";
import { runLabel } from "../format";
import { Loading } from "../ui";

type Anomaly = {
  run_id: string;
  source_name: string;
  metric: "source_count" | "rejection_percentage";
  value: number;
  typical: number;
  direction: "higher" | "lower";
};
type Report = {
  enough_history: boolean;
  run_count: number;
  min_history: number;
  items: Anomaly[];
};

const decode = (value: unknown): Report => {
  const v = value as Report | null;
  if (!v || typeof v !== "object" || !Array.isArray(v.items))
    throw new Error("Unsupported analytics response");
  return v;
};

const round = (n: number) => Math.round(n * 10) / 10;

function sentence(a: Anomaly) {
  const name = runLabel({ source_name: a.source_name });
  if (a.metric === "source_count")
    return `${name}: ${round(a.value)} ${tr("orders")}. ${tr("Usually about")} ${round(a.typical)}. ${tr(a.direction === "lower" ? "Much fewer than normal." : "Much more than normal.")}`;
  return `${name}: ${round(a.value)}% ${tr("of orders were rejected")}. ${tr("Usually about")} ${round(a.typical)}%. ${tr(a.direction === "higher" ? "Much more than normal." : "Much fewer than normal.")}`;
}

/** "Something looks unusual": runs that differ a lot from the ones before them. */
export function Anomalies({
  sourceKind,
  revision,
}: {
  sourceKind: string;
  revision: number;
}) {
  const report = useResource(
    `/data-health/anomalies${sourceKind ? `?source_kind=${sourceKind}` : ""}`,
    decode,
    revision,
  );
  return (
    <section className="anomalies" aria-label={tr("Unusual changes")}>
      <h2>{tr("Unusual changes")}</h2>
      <p className="anomalies-intro">
        {tr(
          "ProofLine learns what is normal from earlier files and warns you when a file is very different, for example far fewer orders than usual.",
        )}
      </p>
      {report.loading && <Loading />}
      {report.error && (
        <p className="anomalies-note">
          {tr("Could not check for unusual changes right now.")}
        </p>
      )}
      {report.data && !report.data.enough_history && (
        <p className="anomalies-note">
          {tr("Not enough history yet. ProofLine needs at least")}{" "}
          {report.data.min_history + 1} {tr("files to learn what is normal.")}
        </p>
      )}
      {report.data &&
        report.data.enough_history &&
        report.data.items.length === 0 && (
          <p className="anomalies-ok">
            {tr("Nothing unusual. Every file looks like the ones before it.")}
          </p>
        )}
      {report.data && report.data.items.length > 0 && (
        <ul>
          {report.data.items.map((a) => (
            <li key={`${a.run_id}:${a.metric}`}>
              <span aria-hidden="true">⚠</span> {sentence(a)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
