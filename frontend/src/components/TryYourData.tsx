import { useRef, useState } from "react";
import { getLanguage, tr } from "../i18n";
import { visitorToken } from "../visitor";
import { setCheckedRun } from "../assistantContext";

const TEMPLATE = `order_id,customer_id,quantity,unit_price,order_date
ORD-001,CUST-01,2,12.50,2026-01-01
ORD-002,CUST-02,1,4.00,2026-01-02
ORD-001,CUST-01,2,12.50,2026-01-01
ORD-003,,3,9.99,2026-01-03
ORD-004,CUST-04,0,5.00,2026-01-04
`;
const MAX_BYTES = 1_000_000;

const COLUMNS: [string, string, string, string][] = [
  [
    "order_id",
    "Order number",
    "ORD-001",
    "Letters, numbers, - or _ (up to 64)",
  ],
  [
    "customer_id",
    "Customer number",
    "CUST-01",
    "Letters, numbers, - or _ (cannot be empty)",
  ],
  ["quantity", "How many items", "2", "Whole number from 1 to 1,000,000"],
  [
    "unit_price",
    "Price of one item",
    "12.50",
    "Number, 0 or more, up to 2 decimals",
  ],
  ["order_date", "Order date", "2026-01-31", "Year-month-day (YYYY-MM-DD)"],
];

function FileGuide() {
  return (
    <details className="try-guide">
      <summary>{tr("What file can I upload?")}</summary>
      <ul>
        <li>
          {tr(
            "An Excel (.xlsx) or CSV file, up to 2,000 orders. Column names can be anything, in Arabic or English: ProofLine works them out and you can correct them.",
          )}
        </li>
        <li>{tr("It needs these 5 pieces of information for each order:")}</li>
        <li>
          {tr(
            "Lines that break a rule are not deleted: they are marked as rejected and you can see why.",
          )}
        </li>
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
type Result = {
  id: string;
  counts: Record<string, number>;
  rejected: Rejected[];
  cleanCsv: string;
  reviewCsv: string;
};
type Preview = {
  columns: string[];
  row_count: number;
  mapping: Record<string, string | null>;
  method: "rules" | "ai";
};
type Upload = { name: string; base64: string };

const FIELD_NAMES: Record<string, string> = {
  order_id: "Order number",
  customer_id: "Customer number",
  quantity: "How many items",
  unit_price: "Price of one item",
  order_date: "Order date",
};
const FIELDS = Object.keys(FIELD_NAMES);

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
const textToUpload = (name: string, text: string): Upload => ({
  name,
  base64: toBase64(new TextEncoder().encode(text)),
});

const csvCell = (value: string) =>
  /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
const csvLine = (cells: string[]) => cells.map(csvCell).join(",");

function download(name: string, text: string) {
  // The BOM makes Excel open Arabic text correctly.
  const url = URL.createObjectURL(
    new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

const reasonText: Record<string, string> = {
  DUPLICATE_ORDER_ID:
    "Same order number appears twice. Only the first one is kept.",
  INVALID_ORDER_ID:
    "Order number is empty or has characters that are not allowed.",
  INVALID_CUSTOMER_ID:
    "Customer number is missing or has characters that are not allowed.",
  INVALID_QUANTITY: "Quantity must be a whole number of 1 or more.",
  INVALID_UNIT_PRICE:
    "Price must be a number of 0 or more, with up to 2 decimals.",
  INVALID_ORDER_DATE: "Date is not a real date in YYYY-MM-DD format.",
  INVALID_COLUMNS: "This line has the wrong number of values.",
};

function parseResult(record: Record<string, unknown>): Result {
  const raw = Array.isArray(record.raw_orders)
    ? (record.raw_orders as Record<string, unknown>[])
    : [];
  const byId = new Map(raw.map((row) => [row.id, row]));
  const rejectedIds = new Set(
    (Array.isArray(record.rejected_orders)
      ? (record.rejected_orders as Record<string, unknown>[])
      : []
    ).map((item) => item.raw_order_id),
  );
  const values = (row: Record<string, unknown>) => {
    const data = (row.data ?? {}) as Record<string, unknown>;
    return FIELDS.map((f) =>
      typeof data[f] === "string" ? (data[f] as string) : "",
    );
  };
  const cleanCsv =
    [
      csvLine(FIELDS),
      ...raw
        .filter((r) => !rejectedIds.has(r.id))
        .map((r) => csvLine(values(r))),
    ].join("\n") + "\n";
  const rejected = (
    Array.isArray(record.rejected_orders)
      ? (record.rejected_orders as Record<string, unknown>[])
      : []
  )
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
  const reviewCsv =
    [
      csvLine(["line", ...FIELDS, "why"]),
      ...rejected.map((item) => {
        const source = raw.find((r) => r.row_number === item.row);
        return csvLine([
          String(item.row + 1),
          ...(source ? values(source) : FIELDS.map(() => "")),
          tr(reasonText[item.reason] ?? item.reason),
        ]);
      }),
    ].join("\n") + "\n";
  return {
    id: record.id as string,
    counts: record.counts as Record<string, number>,
    rejected,
    cleanCsv,
    reviewCsv,
  };
}

const errorText = (code: unknown) =>
  code === "UNREADABLE_FILE"
    ? "We couldn't read this file. Use a CSV or an Excel (.xlsx) file."
    : code === "FILE_TOO_BIG"
      ? "The file is too big. Try with up to 2,000 orders."
      : code === "BAD_MAPPING"
        ? "Choose a different column for each of the 5 fields."
        : code === "RATE_LIMITED"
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
export function TryYourData({
  onChecked,
}: {
  onChecked: (runId: string) => void;
}) {
  const [text, setText] = useState("");
  const [upload, setUpload] = useState<Upload | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [summary, setSummary] = useState<{
    text: string | null;
    loading: boolean;
  } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const mappingComplete = (m: Record<string, string | null>) =>
    FIELDS.every((f) => m[f]) &&
    new Set(FIELDS.map((f) => m[f])).size === FIELDS.length;

  const post = async (path: string, body: unknown) => {
    const response = await fetch(`/api/smart-import/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Visitor-Token": visitorToken(),
      },
      body: JSON.stringify(body),
    });
    const record = (await response.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!response.ok) {
      const detail = record?.detail as Record<string, unknown> | undefined;
      throw new Error(tr(errorText(detail?.error)));
    }
    return record;
  };

  const runCheck = async (
    file: Upload,
    chosen: Record<string, string | null>,
  ) => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const record = await post("check", {
        file_name: file.name,
        content_base64: file.base64,
        mapping: chosen,
      });
      if (!record || typeof record.id !== "string")
        throw new Error(tr(errorText(null)));
      setResult(parseResult(record));
      setCheckedRun(record.id);
      void loadSummary(record.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr(errorText(null)));
    } finally {
      setBusy(false);
    }
  };

  /** A short plain-language report written by the AI from numbers ProofLine computed. */
  const loadSummary = async (runId: string) => {
    setSummary({ text: null, loading: true });
    try {
      const response = await fetch("/api/assistant/file-summary", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Visitor-Token": visitorToken(),
        },
        body: JSON.stringify({ run_id: runId, language: getLanguage() }),
      });
      const data = (await response.json().catch(() => null)) as {
        summary?: string | null;
      } | null;
      setSummary({
        text:
          response.ok && typeof data?.summary === "string"
            ? data.summary
            : null,
        loading: false,
      });
    } catch {
      setSummary({ text: null, loading: false });
    }
  };

  /** Read the file, let ProofLine work out its columns, and check straight away when it is sure. */
  const analyse = async (file: Upload, autoCheck: boolean) => {
    setUpload(file);
    setBusy(true);
    setError(null);
    setResult(null);
    setSummary(null);
    setPreview(null);
    try {
      const record = (await post("preview", {
        file_name: file.name,
        content_base64: file.base64,
      })) as Preview | null;
      if (!record || !Array.isArray(record.columns))
        throw new Error(tr(errorText(null)));
      setPreview(record);
      setMapping(record.mapping);
      setBusy(false);
      if (
        autoCheck &&
        record.method === "rules" &&
        mappingComplete(record.mapping)
      )
        await runCheck(file, record.mapping);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr(errorText(null)));
      setBusy(false);
    }
  };

  const readFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError(tr("The file is too big. Try with up to 2,000 orders."));
      return;
    }
    setText("");
    file.arrayBuffer().then(
      (buffer) =>
        void analyse(
          { name: file.name, base64: toBase64(new Uint8Array(buffer)) },
          false,
        ),
      () => setError(tr("Could not read this file.")),
    );
  };

  const downloadTemplate = () => download("proofline-example.csv", TEMPLATE);

  return (
    <section className="try" aria-label={tr("Try it with your own data")}>
      <div className="try-head">
        <div>
          <h2>{tr("Try it with your own data")}</h2>
          <p>
            {tr(
              "Upload your orders file (Excel or CSV, any column names). ProofLine works out the columns, finds the mistakes, and gives you a clean file back.",
            )}
          </p>
        </div>
        <div className="try-quick">
          <button
            className="primary"
            disabled={busy}
            onClick={() => {
              setText(TEMPLATE);
              void analyse(
                textToUpload("proofline-example.csv", TEMPLATE),
                true,
              );
            }}
          >
            {tr("Try with an example")}
          </button>
          <button onClick={downloadTemplate}>
            {tr("Download example file")}
          </button>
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
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          hidden
          onChange={(event) => readFile(event.target.files?.[0])}
        />
        <button onClick={() => fileInput.current?.click()}>
          {tr("Choose a file (Excel or CSV)")}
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
          setUpload(null);
          setPreview(null);
          setResult(null);
        }}
      />
      {preview && (
        <div className="try-mapping">
          <h3>
            {tr(
              preview.method === "ai"
                ? "ProofLine's AI read your columns"
                : "ProofLine read your columns",
            )}
            {upload && (
              <small dir="ltr">
                {" "}
                · {upload.name} · {preview.row_count} {tr("orders")}
              </small>
            )}
          </h3>
          <p>
            {tr(
              "Check that each field points to the right column, then press “Check my data”.",
            )}
          </p>
          <div className="try-mapping-grid">
            {FIELDS.map((field) => (
              <label className="field" key={field}>
                {tr(FIELD_NAMES[field])}
                <select
                  value={mapping[field] ?? ""}
                  onChange={(event) =>
                    setMapping({
                      ...mapping,
                      [field]: event.target.value || null,
                    })
                  }
                  className={mapping[field] ? "" : "missing"}
                >
                  <option value="">{tr("Choose a column…")}</option>
                  {preview.columns.map((column) => (
                    <option key={column} value={column}>
                      {column}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {!mappingComplete(mapping) && (
            <small className="try-warn">
              {tr("Each field needs its own column.")}
            </small>
          )}
        </div>
      )}
      <div className="try-actions">
        <button
          className="primary"
          disabled={
            busy ||
            (!text.trim() && !upload) ||
            (preview !== null && !mappingComplete(mapping))
          }
          onClick={() =>
            void (upload && preview
              ? runCheck(upload, mapping)
              : analyse(textToUpload("pasted-data.csv", text), true))
          }
        >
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
          <div className="try-downloads">
            <button
              className="primary"
              onClick={() => download("clean-orders.csv", result.cleanCsv)}
            >
              ⬇ {tr("Download the clean file")}
            </button>
            {result.rejected.length > 0 && (
              <button
                onClick={() =>
                  download("lines-to-review.csv", result.reviewCsv)
                }
              >
                ⬇ {tr("Download lines to review")}
              </button>
            )}
            <button onClick={() => onChecked(result.id)}>
              {tr("See the problems found")}
            </button>
          </div>
        </div>
      )}
      {result && summary && (summary.loading || summary.text) && (
        <div className="try-summary">
          <h3>✨ {tr("Your file in simple words")}</h3>
          {summary.loading ? (
            <p className="muted">{tr("Writing a short report…")}</p>
          ) : (
            <p>{summary.text}</p>
          )}
          {!summary.loading && (
            <small>
              {tr(
                "Written by AI from the numbers ProofLine counted. Ask “Help me” for more.",
              )}
            </small>
          )}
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
