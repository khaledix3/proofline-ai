"""Vercel entry point for the public ProofLine demo.

Serves the FastAPI backend under /api. On cold start it applies migrations
and, if the database is empty, seeds it with the bundled synthetic sample
and the controlled fault scenarios. No source data is uploaded or modified.
"""
import os
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

# Vercel/Neon provide postgres:// URLs; the app requires postgresql+psycopg.
_raw = os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or ""
for prefix in ("postgresql://", "postgres://"):
    if _raw.startswith(prefix):
        _raw = "postgresql+psycopg://" + _raw[len(prefix):]
if _raw:
    os.environ["DATABASE_URL"] = _raw

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app as backend  # noqa: E402

SCENARIOS = ["duplicate_records", "missing_records", "schema_drift", "late_arrival", "normal_v2"]
_ready = threading.Lock()
_done = False


def _prepare() -> None:
    global _done
    if _done or not _raw:
        return
    with _ready:
        if _done:
            return
        from alembic import command
        from alembic.config import Config

        from alembic.script import ScriptDirectory
        from sqlalchemy import create_engine, text

        cfg = Config(str(ROOT / "alembic.ini"))
        cfg.set_main_option("script_location", str(ROOT / "backend" / "migrations"))
        head = ScriptDirectory.from_config(cfg).get_current_head()
        # Cold starts are the slow part: skip migrations and seeding when the
        # database is already up to date and has data (one quick query).
        engine = create_engine(os.environ["DATABASE_URL"], connect_args={"connect_timeout": 15})
        try:
            with engine.connect() as connection:
                try:
                    current = connection.execute(text("SELECT version_num FROM alembic_version")).scalar()
                    has_runs = connection.execute(text("SELECT EXISTS (SELECT 1 FROM pipeline_runs)")).scalar()
                except Exception:
                    current, has_runs = None, False
        finally:
            engine.dispose()
        if current == head and has_runs:
            _done = True
            return
        if current != head:
            command.upgrade(cfg, "head")

        client = TestClient(backend)
        runs = client.get("/pipeline-runs").json()
        empty = not (runs.get("items") if isinstance(runs, dict) else runs)
        if empty:
            first = client.post("/pipeline-runs/test").json()
            for name in SCENARIOS:
                client.post(f"/pipeline-runs/scenarios/{name}")
            if isinstance(first, dict) and first.get("id"):
                client.post("/reliability-lab/evaluations", json={"source_run_id": first["id"]})
        _done = True


app = FastAPI(title="ProofLine demo", docs_url=None, redoc_url=None)


@app.middleware("http")
async def ensure_ready(request, call_next):
    try:
        _prepare()
    except Exception:  # the backend still answers with its own safe 503s
        pass
    return await call_next(request)


app.mount("/api", backend)

# Docker / self-hosting: also serve the built dashboard from the same origin.
_dist = ROOT / "frontend" / "dist"
if os.getenv("SERVE_FRONTEND") == "1" and _dist.is_dir():
    from fastapi.staticfiles import StaticFiles  # noqa: E402

    app.mount("/", StaticFiles(directory=str(_dist), html=True), name="dashboard")
