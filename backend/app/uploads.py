"""Privacy and abuse limits for visitor CSV uploads."""
from datetime import timedelta
from hashlib import sha256

from fastapi import HTTPException, Request
from sqlalchemy import and_, func, select

from app.models import PipelineRun, VisitorUpload, utc_now

VISIBLE_FOR = timedelta(hours=24)
PER_CLIENT_PER_HOUR = 10
GLOBAL_PER_DAY = 500


def digest(value: str) -> str:
    return sha256(value.encode("utf-8")).hexdigest()


def visitor_token(request: Request) -> str | None:
    token = request.headers.get("x-visitor-token", "").strip()
    return token if 16 <= len(token) <= 128 else None


def client_key(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return forwarded or (request.client.host if request.client else "unknown")


def hidden_upload_runs(token: str | None):
    """Run ids of uploads the current visitor must not see in lists.

    Everyone else's uploads are hidden; your own disappear after 24 hours."""
    query = select(VisitorUpload.run_id)
    if token:
        mine = and_(VisitorUpload.token_hash == digest(token),
                    VisitorUpload.created_at > utc_now() - VISIBLE_FOR)
        query = query.where(~mine)
    # Uploads made before ownership was recorded have no owner: hide them from everyone.
    legacy = select(PipelineRun.id).where(PipelineRun.source_name.like("upload: %"),
                                          ~PipelineRun.id.in_(select(VisitorUpload.run_id)))
    return query.union(legacy)


def check_rate_limit(session, token: str, client: str) -> None:
    now = utc_now()
    hour = now - timedelta(hours=1)
    mine = session.scalar(select(func.count()).select_from(VisitorUpload).where(
        VisitorUpload.created_at > hour,
        (VisitorUpload.token_hash == digest(token)) | (VisitorUpload.client_hash == digest(client))))
    if mine >= PER_CLIENT_PER_HOUR:
        session.rollback()
        raise HTTPException(429, detail={"error": "RATE_LIMITED", "limit": PER_CLIENT_PER_HOUR})
    total = session.scalar(select(func.count()).select_from(VisitorUpload).where(
        VisitorUpload.created_at > now - timedelta(days=1)))
    if total >= GLOBAL_PER_DAY:
        session.rollback()
        raise HTTPException(429, detail={"error": "DEMO_FULL"})
    session.rollback()  # End the read-only transaction before the pipeline opens its own.


def record_upload(session, run_id: str, token: str, client: str) -> None:
    with session.begin():
        session.add(VisitorUpload(run_id=run_id, token_hash=digest(token),
                                  client_hash=digest(client), created_at=utc_now()))
