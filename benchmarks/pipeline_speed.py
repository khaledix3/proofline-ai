"""Measure how fast the pipeline checks a file of N orders.

Usage: DATABASE_URL=postgresql+psycopg://... python benchmarks/pipeline_speed.py 10000
Generates N orders with ~2% duplicates and ~3% invalid rows, then times the full
pipeline: ingest, validate, store, publish the report and run all detectors.
"""
import random
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from sqlalchemy.orm import Session  # noqa: E402

from app.database import get_engine  # noqa: E402
from app.pipeline.service import execute_pipeline  # noqa: E402


def make_csv(n: int, seed: int = 7) -> str:
    rng = random.Random(seed)
    lines = ["order_id,customer_id,quantity,unit_price,order_date"]
    for i in range(n):
        order = f"ORD-{i:07d}" if rng.random() > 0.02 else f"ORD-{max(0, i - 1):07d}"
        quantity = str(rng.randint(1, 9)) if rng.random() > 0.03 else "0"
        lines.append(f"{order},CUST-{rng.randint(1, 5000):05d},{quantity},{rng.randint(100, 9999) / 100:.2f},2026-0{rng.randint(1, 9)}-1{rng.randint(0, 9)}")
    return "\n".join(lines) + "\n"


def main() -> None:
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 10_000
    profile = "--profile" in sys.argv
    source = make_csv(n)
    with Session(get_engine()) as session:
        if profile:
            import cProfile
            import pstats
            profiler = cProfile.Profile()
            profiler.enable()
        started = time.perf_counter()
        execute_pipeline(session, source, f"benchmark_{n}.csv")
        seconds = time.perf_counter() - started
        if profile:
            profiler.disable()
            pstats.Stats(profiler).sort_stats("cumulative").print_stats(25)
    print(f"BENCHMARK rows={n} seconds={seconds:.2f} rows_per_second={n / seconds:,.0f}")


if __name__ == "__main__":
    main()
