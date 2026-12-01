"""Read a visitor's CSV or Excel file into a header + rows of text."""
import base64
import binascii
import csv
import io
import re
from datetime import date, datetime

MAX_BYTES = 1_000_000
MAX_ROWS = 2_000


class FileProblem(ValueError):
    def __init__(self, code: str, **extra):
        self.code, self.extra = code, extra
        super().__init__(code)


def decode_upload(content_base64: str) -> bytes:
    try:
        data = base64.b64decode(content_base64, validate=True)
    except (binascii.Error, ValueError):
        raise FileProblem("UNREADABLE_FILE") from None
    if not data:
        raise FileProblem("NO_ROWS")
    if len(data) > MAX_BYTES:
        raise FileProblem("FILE_TOO_BIG", limit_bytes=MAX_BYTES)
    return data


def cell_text(value) -> str:
    """Excel cells to plain text without inventing precision."""
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.date().isoformat() if value.time() == datetime.min.time() else value.isoformat(sep=" ")
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, bool):
        return str(value)
    if isinstance(value, float):
        return str(int(value)) if value.is_integer() else format(round(value, 10), "f").rstrip("0").rstrip(".")
    return str(value).strip()


def read_table(file_name: str, data: bytes) -> tuple[list[str], list[list[str]]]:
    name = file_name.lower()
    if name.endswith((".xlsx", ".xlsm")) or data[:2] == b"PK":
        rows = _read_excel(data)
    else:
        rows = _read_csv(data)
    rows = [row for row in rows if any(cell.strip() for cell in row)]
    if not rows:
        raise FileProblem("NO_ROWS")
    header = [cell.strip() or f"column {i + 1}" for i, cell in enumerate(rows[0])]
    body = [(row + [""] * len(header))[:len(header)] for row in rows[1:]]
    if not body:
        raise FileProblem("NO_ROWS")
    if len(body) > MAX_ROWS:
        raise FileProblem("TOO_MANY_ROWS", limit=MAX_ROWS)
    return header, body


def _read_excel(data: bytes) -> list[list[str]]:
    from openpyxl import load_workbook
    try:
        book = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    except Exception:
        raise FileProblem("UNREADABLE_FILE") from None
    try:
        sheet = book.worksheets[0]
        rows = []
        for row in sheet.iter_rows(values_only=True):
            rows.append([cell_text(v) for v in row])
            if len(rows) > MAX_ROWS + 1:
                raise FileProblem("TOO_MANY_ROWS", limit=MAX_ROWS)
        return rows
    finally:
        book.close()


def _read_csv(data: bytes) -> list[list[str]]:
    for encoding in ("utf-8-sig", "cp1256", "latin-1"):
        try:
            text = data.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    sample = text[:5000]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    return [[cell.strip() for cell in row] for row in csv.reader(io.StringIO(text), dialect)]


def tidy(field: str, value: str) -> str:
    """Only safe, unambiguous clean-ups. Anything doubtful is kept so the check can flag it."""
    value = value.strip()
    if field == "order_date":
        m = re.fullmatch(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?", value)
        if m:  # Year first is unambiguous: 2026/1/5 08:30 -> 2026-01-05
            return f"{m[1]}-{int(m[2]):02d}-{int(m[3]):02d}"
    if field in ("quantity", "unit_price") and re.fullmatch(r"-?\d+,\d{1,2}", value):
        return value.replace(",", ".")  # Decimal comma: 2,5 -> 2.5
    return value


def to_standard_csv(header: list[str], rows: list[list[str]], mapping: dict[str, str], columns: list[str]) -> str:
    index = {name: i for i, name in enumerate(header)}
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(columns)
    for row in rows:
        writer.writerow([tidy(c, row[index[mapping[c]]]) for c in columns])
    return out.getvalue()
