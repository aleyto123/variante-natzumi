"""Expose the automatically generated barcode in PostgreSQL.

Revision ID: f49e351ac782
Revises: f27c42d6810a
"""

import sqlalchemy as sa
from alembic import op

revision = "f49e351ac782"
down_revision = "f27c42d6810a"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("product_variants", sa.Column(
        "barcode", sa.String(32),
        sa.Computed("'NMV:' || CAST(id AS VARCHAR)", persisted=True),
        nullable=False,
    ))
    op.create_unique_constraint(
        "uq_product_variants_barcode", "product_variants", ["barcode"]
    )


def downgrade() -> None:
    op.drop_constraint("uq_product_variants_barcode", "product_variants", type_="unique")
    op.drop_column("product_variants", "barcode")
