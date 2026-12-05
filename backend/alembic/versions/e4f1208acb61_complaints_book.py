"""Add the complaint book and its pending notifications.

Revision ID: e4f1208acb61
Revises: 92c5f90fd6ef
"""

import sqlalchemy as sa
from alembic import op

revision = "e4f1208acb61"
down_revision = "92c5f90fd6ef"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "complaint_books",
        sa.Column("code", sa.String(24), nullable=False),
        sa.Column("last_number", sa.BigInteger(), server_default="0", nullable=False),
        sa.PrimaryKeyConstraint("code"),
        sa.CheckConstraint("last_number >= 0", name=op.f("ck_complaint_books_nonnegative_counter")),
    )
    op.create_table(
        "complaints",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("book_code", sa.String(24), nullable=False),
        sa.Column("number", sa.BigInteger(), nullable=False),
        sa.Column("case_number", sa.String(64), nullable=False),
        sa.Column("idempotency_key", sa.Uuid(), nullable=False),
        sa.Column("request_digest", sa.String(64), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("kind", sa.String(8), nullable=True),
        sa.Column("status", sa.String(32), server_default="RECIBIDO", nullable=False),
        sa.Column("form_version", sa.String(24), nullable=False),
        sa.Column("submission", sa.JSON(), nullable=False),
        sa.Column("provider", sa.JSON(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["book_code"], ["complaint_books.code"]),
        sa.UniqueConstraint("book_code", "number", name="uq_complaints_book_number"),
        sa.UniqueConstraint("case_number"),
        sa.UniqueConstraint("idempotency_key"),
        sa.CheckConstraint("number > 0", name=op.f("ck_complaints_positive_number")),
        sa.CheckConstraint("kind IN ('RECLAMO','QUEJA')", name=op.f("ck_complaints_kind")),
    )
    op.create_index("ix_complaints_submitted_at", "complaints", ["submitted_at"])
    op.create_table(
        "complaint_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("complaint_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["complaint_id"], ["complaints.id"]),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_complaint_events_complaint_id", "complaint_events", ["complaint_id"])
    op.create_table(
        "complaint_notifications",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("complaint_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("status", sa.String(24), server_default="PENDING", nullable=False),
        sa.Column("attempts", sa.Integer(), server_default="0", nullable=False),
        sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["complaint_id"], ["complaints.id"]),
        sa.UniqueConstraint("complaint_id", "kind", name="uq_complaint_notifications_case_kind"),
        sa.CheckConstraint(
            "attempts >= 0", name=op.f("ck_complaint_notifications_nonnegative_attempts")
        ),
    )
    op.create_index(
        "ix_complaint_notifications_next_attempt_at",
        "complaint_notifications",
        ["next_attempt_at"],
    )


def downgrade() -> None:
    op.drop_table("complaint_notifications")
    op.drop_table("complaint_events")
    op.drop_table("complaints")
    op.drop_table("complaint_books")
