"""Work out which column in the visitor's file is which ProofLine field.

Rules first (English and Arabic names). Optionally an AI model refines it, but
it only sees column names and the *shape* of the values (number, date, text...),
never the values themselves, so customer data does not leave the server.
"""
import json
import logging
import re

from app.investigation import provider
from app.investigation.provider import GEMINI_BASE_URL, ProviderUnavailable

log = logging.getLogger("proofline.smartimport")

FIELDS = ["order_id", "customer_id", "quantity", "unit_price", "order_date"]

SYNONYMS = {
    "order_id": ["order id", "order", "order no", "order number", "order #", "invoice", "invoice no", "invoiceno",
                 "transaction id", "رقم الطلب", "الطلب", "رقم الفاتورة", "الفاتورة", "طلب"],
    "customer_id": ["customer id", "customer", "customer no", "client", "client id", "customerid", "buyer",
                    "رقم الزبون", "الزبون", "رقم العميل", "العميل", "زبون", "عميل"],
    "quantity": ["quantity", "qty", "qnty", "amount", "count", "units", "pieces", "الكمية", "كمية", "العدد", "عدد القطع"],
    "unit_price": ["unit price", "unitprice", "price", "unit cost", "item price", "سعر القطعة", "السعر", "سعر", "سعر الوحدة"],
    "order_date": ["order date", "date", "invoice date", "invoicedate", "created", "created at", "day",
                   "تاريخ الطلب", "التاريخ", "تاريخ", "اليوم"],
}


def normalize(name: str) -> str:
    name = name.lower().replace("_", " ").replace("-", " ")
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s#؀-ۿ]", " ", name)).strip()


def rule_mapping(header: list[str]) -> dict[str, str | None]:
    result: dict[str, str | None] = {}
    used: set[str] = set()
    for field in FIELDS:
        names = [field.replace("_", " ")] + SYNONYMS[field]
        best = None
        for exact in (True, False):
            for column in header:
                if column in used:
                    continue
                n = normalize(column)
                if (exact and n in names) or (not exact and any(re.search(rf"(^|\s){re.escape(s)}(\s|$)", n) for s in names if len(s) > 3)):
                    best = column
                    break
            if best:
                break
        result[field] = best
        if best:
            used.add(best)
    return result


def value_shape(values: list[str]) -> dict:
    filled = [v for v in values if v.strip()]
    def share(pattern):
        return round(sum(bool(re.fullmatch(pattern, v.strip())) for v in filled) / len(filled), 2) if filled else 0
    return {"empty_share": round(1 - len(filled) / len(values), 2) if values else 1,
            "whole_numbers": share(r"-?\d+"), "decimals": share(r"-?\d+[.,]\d+"),
            "dates": share(r"\d{4}-\d{1,2}-\d{1,2}.*|\d{1,2}[/.]\d{1,2}[/.]\d{2,4}.*"),
            "letters_and_digits": share(r"[A-Za-z؀-ۿ]+[-_ ]?\d+|\d+[-_ ]?[A-Za-z؀-ۿ]+"),
            "distinct_share": round(len(set(filled)) / len(filled), 2) if filled else 0}


def ai_mapping(header: list[str], rows: list[list[str]]) -> dict[str, str | None] | None:
    try:
        key, model, timeout = provider.settings()
    except ProviderUnavailable:
        return None
    sample = rows[:200]
    profile = [{"column": column, **value_shape([row[i] for row in sample])} for i, column in enumerate(header)]
    system = ("Map spreadsheet columns to ProofLine order fields. Fields: order_id (order/invoice number), "
              "customer_id (customer/client number), quantity (items count), unit_price (price of one item), "
              "order_date (date of the order). You only get column names and value statistics. "
              "Reply with one JSON object whose keys are exactly the 5 fields and whose values are an exact column "
              "name from the list or null when no column fits. Never use a column twice.")
    base_url = GEMINI_BASE_URL if provider.provider_name() == "gemini" else "https://api.openai.com/v1"
    try:
        with provider.OpenAI(api_key=key, base_url=base_url, timeout=max(timeout, 20), max_retries=0) as client:
            response = client.chat.completions.create(model=model, response_format={"type": "json_object"},
                messages=[{"role": "system", "content": system},
                          {"role": "user", "content": json.dumps(profile, ensure_ascii=False)}], max_tokens=400)
            text = response.choices[0].message.content if response.choices else ""
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", (text or "").strip())
        data = json.loads(text)
    except Exception as exc:
        log.warning("Column mapping AI failed: %s status=%s", type(exc).__name__, getattr(exc, "status_code", None))
        return None
    if not isinstance(data, dict):
        return None
    result, used = {}, set()
    for field in FIELDS:
        value = data.get(field)
        if value in header and value not in used:
            result[field] = value
            used.add(value)
        else:
            result[field] = None
    return result


def suggest(header: list[str], rows: list[list[str]]) -> tuple[dict[str, str | None], str]:
    rules = rule_mapping(header)
    if all(rules.values()):
        return rules, "rules"
    ai = ai_mapping(header, rows)
    if not ai:
        return rules, "rules"
    merged, used = {}, set()
    for field in FIELDS:  # Trust exact-name rules first, then fill gaps from the AI.
        choice = rules[field] or ai[field]
        if choice in used:
            choice = None
        merged[field] = choice
        if choice:
            used.add(choice)
    return merged, "ai"
