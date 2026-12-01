import { useRef, useState } from "react";
import { tr } from "../i18n";
import { visitorToken } from "../visitor";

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

type Rejected = { row: number; orderId: string; reason: string };
type Result = { id: string; counts: Record<string, number>; rejected: Rejected[] };

const reasonText: Record<string, string> = {
  DUPLICATE_ORDER_ID: "Same order number appears twice. Only the first one is kept.",
  INVALID_ORDER_ID: "Order number is empty or has characters that are not allowed.",
  INVALID_CUSTOMER_ID: "Customer number is missing or has characters that are not allowed.",
  INVALID_QUANTITY: "Quantity must be a whole number of 1 or more.",
  INVALID_UNIT_PRICE: "Price must be a number of 0 or more, with up to 2 decimals.",
  INVALID_ORDER_DATE: "Date is not a real date in YYYY-MM-DD format.",
  INVALID_COLUMNS: "This line has the wrong number of values.",
};

function parseResult(record: Record<string, unknown>): Result {
  const raw = Array.isArray(record.raw_orders) ? (record.raw_orders as Record<string, unknown>[]) : [];
  const byId = new Map(raw.map((row) => [row.id, row]));
  const rejected = (Array.isArray(record.rejected_orders) ? (record.rejected_orders as Record<string, unknown>[]) : [])
    .map((item) => {
      const source = byId.get(item.raw_order_id);
      const data = (source?.data ?? {}) as Record<string, unknown>;
      return {
        row: typeof source?.row_number === "number" ? source.row_number : 0,
        orderId: typeof data.order_id === "string" ? data.order_id : "—",
        reason: typeof item.reason_code === "string" ? item.reason_code : "",
      };
    })
    .sort((a, b) => a.row - b.row);
  return { id: record.id as string, counts: record.counts as Record<string, number>, rejected };
}

const errorText = (code: unknown) =>
  code === "RATE_LIMITED"
    ? "You've checked 10 files in the last hour. Please wait a bit and try again."
    : code === "DEMO_FULL"
      ? "The demo has reached today's upload limit. Please try again tomorrow."
      : code === "BAD_HEADER"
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

  const check = async (csv = text, fileName = name) => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/pipeline-runs/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Visitor-Token": visitorToken() },
        body: JSON.stringify({ csv, name: fileName }),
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
      setResult(parseResult(record));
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
        <div className="try-quick">
          <button
            className="primary"
            disabled={busy}
            onClick={() => {
              setText(TEMPLATE);
              setName("proofline-example.csv");
              void check(TEMPLATE, "proofline-example.csv");
            }}
          >
            {tr("Try with an example")}
          </button>
          <button onClick={downloadTemplate}>{tr("Download example file")}</button>
        </div>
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
        <button className="primary" disabled={!text.trim() || busy} onClick={() => void check()}>
          {busy ? tr("Checking…") : tr("Check my data")}
        </button>
        <small>
          {tr(
            "Only you can see what you upload, and it disappears from your view after 24 hours. Still, don't upload real names, emails or private data.",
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
      {result && result.rejected.length > 0 && (
        <div className="try-rejected">
          <h3>{tr("Rejected lines and why")}</h3>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{tr("Line")}</th>
                  <th>{tr("Order")}</th>
                  <th>{tr("Why it was rejected")}</th>
                </tr>
              </thead>
              <tbody>
                {result.rejected.map((item) => (
                  <tr key={`${item.row}:${item.orderId}`}>
                    <td>{item.row + 1}</td>
                    <td>
                      <code dir="ltr">{item.orderId}</code>
                    </td>
                    <td>{tr(reasonText[item.reason] ?? item.reason)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
