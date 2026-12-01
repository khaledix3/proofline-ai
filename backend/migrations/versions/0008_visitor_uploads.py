"""Visitor CSV uploads: private to the uploader and visible for 24 hours."""
from alembic import op
import sqlalchemy as sa
revision = "0008_visitor_uploads"
down_revision = "0007_reliability_lab"
branch_labels = depends_on = None


def upgrade():
    op.create_table("visitor_uploads",
        sa.Column("run_id", sa.String(36), sa.ForeignKey("pipeline_runs.id"), primary_key=True),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("client_hash", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_visitor_uploads_token_hash", "visitor_uploads", ["token_hash"])
    op.create_index("ix_visitor_uploads_client_hash", "visitor_uploads", ["client_hash"])
    op.create_index("ix_visitor_uploads_created_at", "visitor_uploads", ["created_at"])


def downgrade():
    # Downgrades are usually chained further back; refuse before any DDL when an
    # older migration would refuse, so a failed downgrade never half-applies.
    if op.get_context().as_sql:
        raise RuntimeError("Live audit safety check required")
    bind = op.get_bind()
    if bind.scalar(sa.text("SELECT count(*) FROM lab_evaluations")):
        raise RuntimeError("Downgrade refused: durable reliability lab audit records would be lost")
    if bind.scalar(sa.text("SELECT count(*) FROM replay_audits")):
        raise RuntimeError("Downgrade refused: durable replay audit records would be lost")
    if bind.scalar(sa.text("SELECT count(*) FROM dataset_imports")):
        raise RuntimeError("Downgrade refused: source provenance would be lost")
    op.drop_table("visitor_uploads")
