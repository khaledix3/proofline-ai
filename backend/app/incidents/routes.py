from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict
from app.investigation.service import investigate
from app.replay.errors import ReplayRejected
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_session
from app.models import Incident, DatasetImport
from app.lineage.service import incident_lineage

router = APIRouter(prefix="/incidents", tags=["incidents"])


def incident_result(incident: Incident) -> dict:
    return {"id": incident.id, "run_id": incident.run_id, "incident_type": incident.incident_type,
            "stage": incident.stage, "affected_count": incident.affected_count,
            "detected_at": incident.detected_at, "evidence": incident.evidence}


@router.get("")
def list_incidents(source_kind: Literal["local_demo", "uci_real", "uci_controlled"] | None = None, run_id: UUID | None = None,
                   incident_type: Literal["DUPLICATE_RECORDS", "MISSING_RECORDS", "SCHEMA_DRIFT", "LATE_ARRIVING_DATA"] | None = None,
                   limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0),
                   sort: Literal["oldest", "newest"] = "oldest",
                   request: Request = None, session: Session = Depends(get_session)):
    from app.uploads import hidden_upload_runs, visitor_token
    query = select(Incident).where(~Incident.run_id.in_(hidden_upload_runs(visitor_token(request) if request else None)))
    if source_kind is not None:
        predicate = ~Incident.run_id.in_(select(DatasetImport.run_id)) if source_kind == "local_demo" else Incident.run_id.in_(select(DatasetImport.run_id).where(DatasetImport.source_kind == source_kind))
        query = query.where(predicate)
    if run_id is not None:
        query = query.where(Incident.run_id == str(run_id))
    if incident_type is not None:
        query = query.where(Incident.incident_type == incident_type)
    try:
        ordering = Incident.detected_at.desc() if sort == "newest" else Incident.detected_at.asc()
        rows = session.scalars(query.order_by(ordering, Incident.id).limit(limit).offset(offset)).all()
        return {"items": [{**incident_result(row), "source_kind": (session.get(DatasetImport, row.run_id).source_kind if session.get(DatasetImport, row.run_id) else "local_demo")} for row in rows], "limit": limit, "offset": offset}
    except SQLAlchemyError:
        raise HTTPException(503, detail="Database unavailable or migrations missing; see README.") from None


@router.get("/{incident_id}")
def inspect_incident(incident_id: UUID, session: Session = Depends(get_session)):
    try:
        incident = session.get(Incident, str(incident_id))
    except SQLAlchemyError:
        raise HTTPException(503, detail="Database unavailable or migrations missing; see README.") from None
    if incident is None:
        raise HTTPException(404, detail="Incident not found")
    dataset = session.get(DatasetImport, incident.run_id)
    return {**incident_result(incident), "source_kind": dataset.source_kind if dataset else "local_demo"}


@router.get("/{incident_id}/lineage")
def inspect_incident_lineage(incident_id: UUID, session: Session = Depends(get_session)):
    try:
        result = incident_lineage(session, str(incident_id))
    except SQLAlchemyError:
        raise HTTPException(503, detail="Database unavailable or migrations missing; see README.") from None
    if result is None:
        raise HTTPException(404, detail="Incident not found")
    return result


class InvestigationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    use_llm: bool = False


@router.post("/{incident_id}/investigate")
def investigate_incident(incident_id: UUID, request: InvestigationRequest | None = None, session: Session = Depends(get_session)):
    try:
        result = investigate(session, str(incident_id), use_llm=request.use_llm if request else False)
    except ReplayRejected as error:
        raise HTTPException(error.status_code, detail={"code": error.code, "message": error.message}) from None
    except SQLAlchemyError:
        raise HTTPException(503, detail="Database unavailable or migrations missing; see README.") from None
    if result is None:
        raise HTTPException(404, detail="Incident not found")
    return result
