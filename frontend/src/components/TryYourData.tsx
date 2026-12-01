import { useRef, useState } from "react";
import { tr } from "../i18n";

const TEMPLATE = `order_id,customer_id,quantity,unit_price,order_date
ORD-001,CUST-01,2,12.50,2026-01-01
ORD-002,CUST-02,1,4.00,2026-01-02
ORD-001,CUST-01,2,12.50,2026-01-01
ORD-003,,3,9.99,2026-01-03
ORD-004,CUST-04,0,5.00,2026-01-04
`;
const MAX_BYTES = 200_000;

const COLUMNS: [string, string, string, string][] = [
  ["order_id", "Order number", "ORD-001", "Letters, numbers, - or _ (up to 64)"],
  ["customer_id", "Customer number", "CUST-01", "Letters, numbers, - or _ (cannot be empty)"],
  ["quantity", "How many items", "2", "Whole number from 1 to 1,000,000"],
  ["unit_price", "Price of one item", "12.50", "Number, 0 or more, up to 2 decimals"],
  ["order_date", "Order date", "2026-01-31", "Year-month-day (YYYY-MM-DD)"],
];

function FileGuide() {
  return (
    <details className="try-guide" open>
      <summary>{tr("What file can I upload?")}</summary>
      <ul>
        <li>{tr("A CSV file (in Excel: File → Save As → CSV). Up to 2,000 orders.")}</li>
        <li>{tr("One order per line. The first line must be the column names below, in this exact order.")}</li>
        <li>{tr("Lines that break a rule are not deleted: they are marked as rejected and you can see why.")}</li>
      </ul>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{tr("Column")}</th>
              <th>{tr("Meaning")}</th>
              <th>{tr("Example")}</th>
              <th>{tr("Rule")}</th>
            </tr>
          </thead>
          <tbody>
            {COLUMNS.map(([column, meaning, example, rule]) => (
              <tr key={column}>
                <td>
                  <code dir="ltr">{column}</code>
                </td>
                <td>{tr(meaning)}</td>
                <td>
                  <code dir="ltr">{example}</code>
                </td>
                <td>{tr(rule)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="try-sample">{tr("A complete file looks like this:")}</p>
      <pre dir="ltr">{TEMPLATE.split("\n").slice(0, 3).join("\n")}</pre>
    </details>
  );
}

type Result = { id: string; counts: Record<string, number> };

const errorText = (code: unknown) =>
  code === "BAD_HEADER"
    ? "The first line of your file must be exactly: order_id,customer_id,quantity,unit_price,order_date. Download the example file to see the format."
    : code === "NO_ROWS"
      ? "Your file has a header but no orders under it."
      : code === "TOO_MANY_ROWS"
        ? "The file is too big. Try with up to 2,000 orders."
        : "Something went wrong while checking your file. Try again.";

/** Lets a visitor check their own small CSV of orders. */
export function TryYourData({ onChecked }: { onChecked: (runId: string) => void }) {
  const [text, setText] = useState("");
  const [name, setName] = useState("my-data.csv");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const readFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError(tr("The file is too big. Try with up to 2,000 orders."));
      return;
    }
    setName(file.name);
    setResult(null);
    setError(null);
    file.text().then(setText, () => setError(tr("Could not read this file.")));
  };

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([TEMPLATE], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "proofline-example.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const check = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/pipeline-runs/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: text, name }),
      });
      const body: unknown = await response.json().catch(() => null);
      const record = body as Record<string, unknown> | null;
      if (!response.ok) {
        const detail = record?.detail as Record<string, unknown> | undefined;
        setError(tr(errorText(detail?.error)));
        return;
      }
      if (!record || typeof record.id !== "string") {
        setError(tr(errorText(null)));
        return;
      }
      setResult({ id: record.id, counts: record.counts as Record<string, number> });
    } catch {
      setError(tr(errorText(null)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="try" aria-label={tr("Try it with your own data")}>
      <div className="try-head">
        <div>
          <h2>{tr("Try it with your own data")}</h2>
          <p>
            {tr(
              "Upload a small file of orders (CSV) and ProofLine will check it for mistakes in a few seconds.",
            )}
          </p>
        </div>
        <button onClick={downloadTemplate}>{tr("Download example file")}</button>
      </div>
      <FileGuide />
      <div
        className="try-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          readFile(event.dataTransfer.files[0]);
        }}
      >
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(event) => readFile(event.target.files?.[0])}
        />
        <button onClick={() => fileInput.current?.click()}>
          {tr("Choose a CSV file")}
        </button>
        <span>{tr("or drag it here, or paste it below")}</span>
      </div>
      <textarea
        aria-label={tr("Your data")}
        value={text}
        rows={5}
        dir="ltr"
        placeholder={TEMPLATE.split("\n").slice(0, 3).join("\n")}
        onChange={(event) => {
          setText(event.target.value);
          setResult(null);
        }}
      />
      <div className="try-actions">
        <button className="primary" disabled={!text.trim() || busy} onClick={check}>
          {busy ? tr("Checking…") : tr("Check my data")}
        </button>
        <small>
          {tr(
            "This is a public demo: anyone can see what you upload. Don't upload real names, emails or private data.",
          )}
        </small>
      </div>
      {error && <p className="try-error">{error}</p>}
      {result && (
        <div className="try-result">
          <p>
            {tr("Checked")} <strong>{result.counts.source_count}</strong>{" "}
            {tr("orders:")} <strong>{result.counts.accepted_count}</strong>{" "}
            {tr("passed")}, <strong>{result.counts.rejected_count}</strong>{" "}
            {tr("rejected")}
            {result.counts.duplicate_count
              ? ` (${result.counts.duplicate_count} ${tr("were duplicates")})`
              : ""}
            .
          </p>
          <button className="primary" onClick={() => onChecked(result.id)}>
            {tr("See the problems found")}
          </button>
        </div>
      )}
    </section>
  );
}
