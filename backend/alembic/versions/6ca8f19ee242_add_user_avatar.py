"""Guardar la preferencia de avatar por cuenta."""

import sqlalchemy as sa

from alembic import op

revision = "6ca8f19ee242"
down_revision = "f81d06a231e4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("avatar_id", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "avatar_id")
