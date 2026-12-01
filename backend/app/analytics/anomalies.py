"""Spot unusual runs: "normally ~100 orders a day, today only 20".

Each completed run is compared with the runs before it using a robust z-score
(median and median absolute deviation), which is not thrown off by one odd day.
This is descriptive statistics, not a cause: a flagged run needs a human look.
"""

from statistics import median

from app.analytics.health import build_run_metrics, scoped_runs

MIN_HISTORY = 5  # Need at least this many earlier runs to know what "normal" is.
WINDOW = 30  # Compare with at most the last 30 runs.
Z_THRESHOLD = 3.5  # Common cut-off for the robust (modified) z-score.
RELATIVE_THRESHOLD = 0.5  # When history never varies, flag a change of more than 50%.
METRICS = ("source_count", "rejection_percentage")


def robust_score(value: float, history: list[float]) -> tuple[float | None, float, float]:
    """Return (score, typical, spread). Score is None when it cannot be computed."""
    typical = median(history)
    spread = median(abs(x - typical) for x in history)
    if spread:
        return 0.6745 * (value - typical) / spread, typical, spread
    if typical:
        change = (value - typical) / abs(typical)
        return (Z_THRESHOLD + 1) * (1 if change > 0 else -1) if abs(change) > RELATIVE_THRESHOLD else 0.0, typical, 0.0
    return (None if value == typical else Z_THRESHOLD + 1), typical, 0.0


def find_anomalies(points: list[dict]) -> list[dict]:
    """points: chronological dicts with id, started_at and the METRICS values (None = unknown)."""
    found = []
    for index, point in enumerate(points):
        for metric in METRICS:
            value = point.get(metric)
            history = [p[metric] for p in points[max(0, index - WINDOW) : index] if p.get(metric) is not None]
            if value is None or len(history) < MIN_HISTORY:
                continue
            score, typical, spread = robust_score(float(value), [float(x) for x in history])
            if score is None or abs(score) <= Z_THRESHOLD:
                continue
            found.append(
                {
                    "run_id": point["id"],
                    "source_name": point.get("source_name"),
                    "started_at": point.get("started_at"),
                    "metric": metric,
                    "value": value,
                    "typical": round(typical, 4),
                    "spread": round(spread, 4),
                    "direction": "higher" if score > 0 else "lower",
                    "score": round(score, 2),
                    "history_size": len(history),
                }
            )
    return found


def run_anomalies(session, source_kind=None) -> dict:
    runs = [run for run in scoped_runs(session, source_kind) if run.status == "completed"]
    metrics = build_run_metrics(session, runs)
    points = sorted(
        (
            {
                "id": m["id"],
                "source_name": m["source_name"],
                "started_at": m["started_at"],
                "source_count": m["counts"]["source_count"],
                "rejection_percentage": m["rejection_percentage"],
            }
            for m in metrics
        ),
        key=lambda p: (p["started_at"], p["id"]),
    )
    return {
        "method": "robust_z_score",
        "threshold": Z_THRESHOLD,
        "min_history": MIN_HISTORY,
        "window": WINDOW,
        "run_count": len(points),
        "enough_history": len(points) > MIN_HISTORY,
        "items": list(reversed(find_anomalies(points))),
    }
