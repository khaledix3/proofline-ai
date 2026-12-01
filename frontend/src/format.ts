import type { IncidentType } from "./types";
import { tr, translateCode, getLanguage } from "./i18n";
export const labels: Record<IncidentType, string> = {
  get MISSING_RECORDS() {
    return tr("Missing records");
  },
  get DUPLICATE_RECORDS() {
    return tr("Duplicate records");
  },
  get SCHEMA_DRIFT() {
    return tr("Schema drift");
  },
  get LATE_ARRIVING_DATA() {
    return tr("Late-arriving data");
  },
};
export const short = (value: string) => value.slice(0, 8);
export const human = translateCode;
export const date = (value: string | null) =>
  value && !Number.isNaN(Date.parse(value))
    ? new Intl.DateTimeFormat(
        getLanguage() === "ar" ? "ar-JO-u-nu-latn" : "en-GB",
        {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "UTC",
          hour12: false,
        },
      ).format(new Date(value)) + " UTC"
    : tr("Not recorded");

const scenarioNames: Record<string, string> = {
  duplicate_records: "Duplicate orders",
  missing_records: "Missing orders",
  schema_drift: "Changed columns",
  late_arrival: "Late data",
  normal_v2: "No mistakes",
  normal: "No mistakes",
  both: "Several mistakes",
};
/** A plain, human name for a checked file (no ids, no file-system names). */
export function runLabel(run: {
  source_name: string;
  counts?: Record<string, number>;
}): string {
  const name = run.source_name ?? "";
  const scenario = name.match(/^synthetic_scenario_(.+?)\.csv$/)?.[1];
  const label = name.startsWith("upload: ")
    ? `${tr("Your file:")} ${name.slice(8)}`
    : name === "synthetic_orders.csv"
      ? tr("Practice example")
      : scenario
        ? `${tr("Practice:")} ${tr(scenarioNames[scenario] ?? scenario.replace(/_/g, " "))}`
        : name;
  const count = run.counts?.source_count;
  return typeof count === "number"
    ? `${label} (${count} ${tr("orders")})`
    : label;
}
