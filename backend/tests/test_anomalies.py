from datetime import datetime, timedelta, timezone

from app.analytics.anomalies import MIN_HISTORY, find_anomalies, robust_score


def points(counts, rates=None):
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    rates = rates or [10.0] * len(counts)
    return [{"id": f"run-{i}", "source_name": "orders.csv", "started_at": start + timedelta(days=i),
             "source_count": c, "rejection_percentage": r} for i, (c, r) in enumerate(zip(counts, rates))]


def test_sudden_drop_in_volume_is_flagged():
    found = find_anomalies(points([100, 104, 98, 101, 99, 103, 20]))
    assert [(a["run_id"], a["metric"], a["direction"]) for a in found] == [("run-6", "source_count", "lower")]
    assert found[0]["typical"] == 100.5


def test_normal_variation_is_not_flagged():
    assert find_anomalies(points([100, 110, 95, 105, 98, 102, 108, 97])) == []


def test_no_verdict_without_enough_history():
    assert find_anomalies(points([100, 100, 100, 5])) == []
    assert MIN_HISTORY == 5


def test_rejection_spike_is_flagged_and_unknown_rates_skipped():
    found = find_anomalies(points([100] * 7, [5.0, 6.0, 5.5, 4.5, 5.0, None, 60.0]))
    assert [(a["run_id"], a["metric"], a["direction"]) for a in found] == [("run-6", "rejection_percentage", "higher")]


def test_constant_history_uses_relative_change():
    assert robust_score(100, [100] * 6)[0] == 0.0
    assert robust_score(40, [100] * 6)[0] < -3.5
    assert robust_score(0, [0] * 6)[0] is None
