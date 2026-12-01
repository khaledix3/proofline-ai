from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.assistant.facts import file_facts, visible_to
from app.assistant.service import RateLimited, chat, check_rate, summarize
from app.database import get_session
from app.models import Incident
from app.uploads import client_key, visitor_token

router = APIRouter(prefix="/assistant", tags=["assistant"])


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=40)
    page: str = Field(default="Incidents", max_length=40)
    language: Literal["ar", "en"] = "en"
    incident_id: UUID | None = None
    run_id: UUID | None = None


class SummaryRequest(BaseModel):
    run_id: UUID
    language: Literal["ar", "en"] = "en"


def facts_for(session, request: Request, run_id: UUID | None):
    if run_id is None:
        return None
    if not visible_to(session, str(run_id), visitor_token(request)):
        raise HTTPException(404, detail={"error": "FILE_NOT_FOUND"})
    return file_facts(session, str(run_id))


@router.post("/chat")
def assistant_chat(body: ChatRequest, request: Request, session: Session = Depends(get_session)):
    try:
        check_rate(client_key(request))
    except RateLimited:
        raise HTTPException(429, detail={"error": "RATE_LIMITED"}) from None
    incident = None
    if body.incident_id:
        row = session.get(Incident, str(body.incident_id))
        if row is not None:
            incident = {"incident_type": row.incident_type, "affected_count": row.affected_count,
                        "stage": row.stage, "detected_at": str(row.detected_at), "evidence": row.evidence}
    facts = facts_for(session, request, body.run_id)
    return chat([m.model_dump() for m in body.messages], body.page, body.language, incident, facts)


@router.post("/file-summary")
def file_summary(body: SummaryRequest, request: Request, session: Session = Depends(get_session)):
    try:
        check_rate(client_key(request))
    except RateLimited:
        raise HTTPException(429, detail={"error": "RATE_LIMITED"}) from None
    return summarize(facts_for(session, request, body.run_id), body.language)
