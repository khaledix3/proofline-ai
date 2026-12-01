"""Numbers about one checked file, computed by the server (never guessed by the AI).

Only aggregates, order numbers and reasons are included. Customer ids and raw
rows are never part of the facts.
"""
from collections import Counter
from decimal import Decimal

from sqlalchemy import select

from app.models import CleanOrder, Incident, PipelineRun, RawOrder, RejectedOrder
from app.uploads import hidden_upload_runs

MAX_REJECTED = 50
MAX_DAYS = 60


def visible_to(session, run_id: str, token: str | None) -> bool:
    hidden = set(session.scalars(hidden_upload_runs(token)))
    return run_id not in hidden and session.get(PipelineRun, run_id) is not None


def file_facts(session, run_id: str) -> dict:
    run = session.get(PipelineRun, run_id)
    raw = {r.id: r for r in session.scalars(select(RawOrder).where(RawOrder.run_id == run_id))}
    clean = session.scalars(select(CleanOrder).where(CleanOrder.run_id == run_id)).all()
    rejected = session.scalars(select(RejectedOrder).where(RejectedOrder.run_id == run_id)).all()
    reasons = Counter(r.reason_code for r in rejected)
    per_day = Counter(c.order_date.isoformat() for c in clean)
    revenue = sum((Decimal(c.quantity) * c.unit_price for c in clean), Decimal(0))
    def order_of(raw_id):
        data = raw[raw_id].original_data if raw_id in raw else {}
        return data.get("order_id") if isinstance(data, dict) and isinstance(data.get("order_id"), str) else None
    lines = sorted(({"line": raw[r.raw_order_id].row_number + 1, "order_id": order_of(r.raw_order_id),
                     "reason": r.reason_code} for r in rejected if r.raw_order_id in raw), key=lambda x: x["line"])
    days = sorted(per_day.items())
    incidents = Counter(i.incident_type for i in session.scalars(select(Incident).where(Incident.run_id == run_id)))
    return {
        "file": (run.source_name or "").removeprefix("upload: "),
        "orders_in_file": len(raw), "ok_orders": len(clean), "rejected_orders": len(rejected),
        "rejected_by_reason": dict(reasons.most_common()),
        "ok_items_total": sum(c.quantity for c in clean),
        "ok_value_total": str(revenue.quantize(Decimal("0.01"))),
        "first_day": days[0][0] if days else None, "last_day": days[-1][0] if days else None,
        "ok_orders_per_day": dict(days[:MAX_DAYS]), "days_truncated": len(days) > MAX_DAYS,
        "rejected_lines": lines[:MAX_REJECTED], "rejected_lines_truncated": len(lines) > MAX_REJECTED,
        "problems_found": dict(incidents),
    }
