import { tr } from "../i18n";

export function SourceFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      {tr("Source category")}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{tr("All sources")}</option>
        <option value="local_demo">{tr("Local synthetic demonstrations")}</option>
        <option value="uci_real">{tr("Real UCI data")}</option>
        <option value="uci_controlled">
          {tr("Controlled faults on real data")}
        </option>
      </select>
    </label>
  );
}
