"""Track which variant labels have been printed.

Revision ID: f27c42d6810a
Revises: e4f1208acb61
"""

import sqlalchemy as sa
from alembic import op

revision = "f27c42d6810a"
down_revision = "e4f1208acb61"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("product_variants", sa.Column("label_printed_at", sa.DateTime(timezone=True)))


def downgrade() -> None:
    op.drop_column("product_variants", "label_printed_at")
