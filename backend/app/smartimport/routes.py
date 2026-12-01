from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_session
from app.pipeline.ingestion import COLUMNS
from app.pipeline.routes import run_visitor_csv
from app.smartimport.mapping import FIELDS, suggest
from app.smartimport.reader import FileProblem, decode_upload, read_table, to_standard_csv

router = APIRouter(prefix="/smart-import", tags=["smart import"])


class FileBody(BaseModel):
    file_name: str = Field(default="my-data.csv", max_length=120)
    content_base64: str = Field(min_length=1, max_length=1_400_000)


class CheckBody(FileBody):
    mapping: dict[str, str]


def load(body: FileBody):
    try:
        return read_table(body.file_name, decode_upload(body.content_base64))
    except FileProblem as problem:
        raise HTTPException(422, detail={"error": problem.code, **problem.extra}) from None


@router.post("/preview")
def preview(body: FileBody):
    header, rows = load(body)
    mapping, method = suggest(header, rows)
    return {"columns": header, "row_count": len(rows), "preview": rows[:5],
            "mapping": mapping, "method": method, "fields": FIELDS}


@router.post("/check")
def check(body: CheckBody, request: Request, session: Session = Depends(get_session)):
    header, rows = load(body)
    if set(body.mapping) != set(FIELDS) or any(v not in header for v in body.mapping.values()) \
            or len(set(body.mapping.values())) != len(FIELDS):
        raise HTTPException(422, detail={"error": "BAD_MAPPING"})
    csv_text = to_standard_csv(header, rows, body.mapping, list(COLUMNS))
    return run_visitor_csv(session, request, csv_text, body.file_name)
