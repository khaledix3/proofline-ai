from uuid import UUID
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select, func
from app.models import PipelineRun, DatasetImport
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_session
from app.lineage.service import run_lineage
from app.pipeline.scenarios import Scenario, run_fault_scenario
from app.pipeline.ingestion import COLUMNS
from app.uploads import check_rate_limit, client_key, hidden_upload_runs, record_upload, visitor_token
from app.pipeline.service import PipelineProcessingError, execute_pipeline, get_run_result, run_local_sample

router = APIRouter(prefix="/pipeline-runs", tags=["local pipeline"])


@router.get("")
def list_pipeline_runs(source_kind: Literal["local_demo", "uci_real", "uci_controlled"] | None = None, status: Literal["running", "completed", "failed"] | None = None,
                       limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0),
                       request: Request = None, session: Session = Depends(get_session)):
    from app.datasets.service import get_source_summary
    hidden = ~PipelineRun.id.in_(hidden_upload_runs(visitor_token(request) if request else None))
    query = select(PipelineRun).where(hidden)
    count = select(func.count()).select_from(PipelineRun).where(hidden)
    if source_kind is not None:
        predicate = ~PipelineRun.id.in_(select(DatasetImport.run_id)) if source_kind == "local_demo" else PipelineRun.id.in_(select(DatasetImport.run_id).where(DatasetImport.source_kind == source_kind))
        query, count = query.where(predicate), count.where(predicate)
    if status is not None:
        query = query.where(PipelineRun.status == status)
        count = count.where(PipelineRun.status == status)
    try:
        rows = session.scalars(query.order_by(PipelineRun.started_at.desc(), PipelineRun.id).limit(limit).offset(offset)).all()
        return {"items": [{"source": get_source_summary(session, row.id), "id": row.id, "status": row.status, "source_name": row.source_name,
                           "started_at": row.started_at, "finished_at": row.finished_at, "error_code": row.error_code,
                           "counts": {key: getattr(row, key) for key in ("source_count", "accepted_count", "rejected_count", "duplicate_count")}}
                          for row in rows], "total": session.scalar(count), "limit": limit, "offset": offset}
    except SQLAlchemyError:
        raise HTTPException(503, detail="Database unavailable or migrations missing; see README.") from None


@router.post("/test", status_code=201)
def launch_test_run(session: Session = Depends(get_session)):
    try:
        run_id = run_local_sample(session)
        return get_run_result(session, run_id)
    except PipelineProcessingError as exc:
        raise HTTPException(500, detail={"error": "PROCESSING_FAILED", "run_id": exc.run_id}) from None
    except SQLAlchemyError:
        raise HTTPException(503, detail="Database unavailable or migrations missing; see README.") from None


MAX_UPLOAD_BYTES = 200_000
MAX_UPLOAD_ROWS = 2_000


class UploadRequest(BaseModel):
    csv: str = Field(min_length=1, max_length=MAX_UPLOAD_BYTES)
    name: str = Field(default="my-data.csv", max_length=100)


@router.post("/upload", status_code=201)
def upload_csv(body: UploadRequest, request: Request, session: Session = Depends(get_session)):
    """Run the pipeline on a small CSV the visitor provides (try-it-yourself)."""
    text = body.csv.lstrip("\ufeff").replace("\r\n", "\n")
    lines = [line for line in text.split("\n") if line.strip()]
    header = [cell.strip() for cell in lines[0].split(",")] if lines else []
    if header != list(COLUMNS):
        raise HTTPException(422, detail={"error": "BAD_HEADER", "expected": list(COLUMNS), "received": header[:20]})
    if len(lines) < 2:
        raise HTTPException(422, detail={"error": "NO_ROWS"})
    if len(lines) - 1 > MAX_UPLOAD_ROWS:
        raise HTTPException(422, detail={"error": "TOO_MANY_ROWS", "limit": MAX_UPLOAD_ROWS})
    return run_visitor_csv(session, request, "\n".join(lines) + "\n", body.name)


def run_visitor_csv(session: Session, request: Request, csv_text: str, file_name: str) -> dict:
    """Check a visitor's orders CSV (standard header) privately, with rate limits."""
    token = visitor_token(request)
    if token is None:
        raise HTTPException(422, detail={"error": "MISSING_VISITOR_TOKEN"})
    client = client_key(request)
    check_rate_limit(session, token, client)
    name = "upload: " + "".join(ch for ch in file_name if ch.isprintable())[:80]
    try:
        run_id = execute_pipeline(session, csv_text, name)
        record_upload(session, run_id, token, client)
        return get_run_result(session, run_id)
    except PipelineProcessingError as exc:
        raise HTTPException(500, detail={"error": "PROCESSING_FAILED", "run_id": exc.run_id}) from None
    except SQLAlchemyError:
        raise HTTPException(503, detail="Database unavailable or migrations missing; see README.") from None


@router.get("/{run_id}")
def inspect_run(run_id: UUID, session: Session = Depends(get_session)):
    try:
        result = get_run_result(session, str(run_id))
    except SQLAlchemyError:
        raise HTTPException(503, detail="Database unavailable or migrations missing; see README.") from None
    if result is None:
        raise HTTPException(404, detail="Pipeline run not found")
    return result


@router.post("/scenarios/{scenario}", status_code=201)
def launch_scenario(scenario: Scenario, session: Session = Depends(get_session)):
    try:
        run_id = run_fault_scenario(session, scenario)
        return get_run_result(session, run_id)
    except PipelineProcessingError as exc:
        raise HTTPException(500, detail={"error": "PROCESSING_FAILED", "run_id": exc.run_id}) from None
    except SQLAlchemyError:
        raise HTTPException(503, detail="Database unavailable or migrations missing; see README.") from None


@router.get("/{run_id}/lineage")
def inspect_run_lineage(run_id: UUID, session: Session = Depends(get_session)):
    try:
        result = run_lineage(session, str(run_id))
    except SQLAlchemyError:
        raise HTTPException(503, detail="Database unavailable or migrations missing; see README.") from None
    if result is None:
        raise HTTPException(404, detail="Pipeline run not found")
    return result
