import { tr } from "../i18n";
import type { Incident, IncidentType } from "../types";

/** Plain-language explanation of each problem type, for non-specialists. */
const plain: Record<
  IncidentType,
  { what: string; why: string; example: string; todo: string }
> = {
  MISSING_RECORDS: {
    what: "Some orders arrived, but never made it into the final report.",
    why: "Reports and dashboards show less than what really happened, so sales look lower than they are.",
    example:
      "Like a shop where 10 customers paid but the end-of-day sheet only lists 9.",
    todo: "Find the missing orders and add them to the report again.",
  },
  DUPLICATE_RECORDS: {
    what: "The same order was recorded more than once.",
    why: "Totals get inflated, so numbers look better than reality.",
    example: "Like scanning the same item twice at the checkout.",
    todo: "Keep one copy of each order and remove the extra ones.",
  },
  SCHEMA_DRIFT: {
    what: "The incoming file changed its shape (a column was renamed, added or removed).",
    why: "The system may silently read the wrong column or skip data.",
    example:
      'Like a form where "Price" was moved to a different box without telling anyone.',
    todo: "Ask whoever sends the file to keep the same columns, or update the system to match.",
  },
  LATE_ARRIVING_DATA: {
    what: "Some data showed up later than expected.",
    why: "Reports made before it arrived were incomplete.",
    example:
      "Like a delivery that arrives after the store has already counted its stock.",
    todo: "Re-run the report after all the data has arrived.",
  },
};

export const plainSummary = (type: IncidentType) =>
  plain[type] ? tr(plain[type].what) : "";

export function PlainExplainer({ incident }: { incident: Incident }) {
  const text = plain[incident.incident_type];
  if (!text) return null;
  const rows: [string, string, string][] = [
    ["What happened", text.what, "?"],
    ["Why it matters", text.why, "!"],
    ["Think of it like", text.example, "≈"],
    ["What you can do", text.todo, "✓"],
  ];
  return (
    <section className="plain" aria-label={tr("In simple words")}>
      <h3>{tr("In simple words")}</h3>
      <div className="plain-grid">
        {rows.map(([title, body, mark]) => (
          <div className="plain-item" key={title}>
            <span className="plain-mark" aria-hidden="true">
              {mark}
            </span>
            <div>
              <strong>{tr(title)}</strong>
              <p>{tr(body)}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="plain-count">
        {tr("Records affected:")} <strong>{incident.affected_count}</strong>
        {" · "}
        {tr("Your original data was not changed.")}
      </p>
    </section>
  );
}
