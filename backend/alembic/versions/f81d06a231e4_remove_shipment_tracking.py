"""Conservar contacto de entrega en pedidos y retirar el seguimiento de envíos."""

import sqlalchemy as sa

from alembic import op

revision = "f81d06a231e4"
down_revision = "f49e351ac782"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("orders", sa.Column("delivery_name", sa.String(150)))
    op.add_column("orders", sa.Column("delivery_phone", sa.String(40)))
    op.add_column("orders", sa.Column("delivery_address", sa.String(300)))
    op.execute("""
        UPDATE orders AS o
        SET delivery_name = s.recipient,
            delivery_phone = s.phone,
            delivery_address = s.address
        FROM shipments AS s
        WHERE s.order_id = o.id
    """)
    op.execute("""
        UPDATE orders AS o
        SET delivery_name = COALESCE(o.delivery_name, c.name),
            delivery_phone = COALESCE(o.delivery_phone, c.phone),
            delivery_address = COALESCE(o.delivery_address, c.address)
        FROM customers AS c
        WHERE o.customer_id = c.id AND o.code NOT LIKE 'POS-%'
    """)
    op.execute("""
        DELETE FROM role_permissions
        WHERE permission_id IN (SELECT id FROM permissions WHERE code = 'orders:dispatch')
    """)
    op.execute("DELETE FROM permissions WHERE code = 'orders:dispatch'")
    op.drop_table("shipment_events")
    op.drop_table("shipments")
    op.drop_column("orders", "tracking")
    op.drop_column("orders", "dispatch_status")


def downgrade() -> None:
    raise NotImplementedError("El historial retirado se recupera desde un respaldo.")
