from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.assistant.service import RateLimited, chat, check_rate
from app.database import get_session
from app.models import Incident
from app.uploads import client_key

router = APIRouter(prefix="/assistant", tags=["assistant"])


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=40)
    page: str = Field(default="Incidents", max_length=40)
    language: Literal["ar", "en"] = "en"
    incident_id: UUID | None = None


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
    return chat([m.model_dump() for m in body.messages], body.page, body.language, incident)
