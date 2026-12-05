# Modelo de Datos — Línea Kids Matías

> Estado: **FASE 2 — Diseño (pendiente de aprobación).**
> DDL conceptual en PostgreSQL. No es migración todavía.

## 0. Decisiones de tipos (crítico)

| Dato | Tipo | Por qué |
|---|---|---|
| Dinero (precios, totales) | `NUMERIC(12,2)` | Precisión exacta. NUNCA `float`/`double`. |
| Cantidades de tela (metros) | `NUMERIC(10,3)` | 3 decimales cubren consumo fraccional real (ej. 18.300 m). |
| Unidades de prenda | `INTEGER` con `CHECK (>= 0)` | Inventario unitario. |
| Fechas/horas | `TIMESTAMPTZ` | Zona horaria explícita (Lima). |
| IDs | `BIGINT`/`UUID` | Ver decisión abajo. |
| Estados | `TEXT` + `CHECK` (o enum nativo) | Extensible sin migración destructiva. |

**IDs:** propongo `UUID v4` como PK de entidades de negocio (seguro en URLs, facilita futura sincronización con Android/offline) y `BIGINT` para tablas de alto volumen/logs. *Pendiente tu OK.*

## 1. Identidad y acceso (RBAC)

```text
users(id PK, email UNIQUE, password_hash, full_name, is_active, created_at, updated_at)
roles(id PK, code UNIQUE, name)
permissions(id PK, code UNIQUE, description)
user_roles(user_id FK, role_id FK, PK(user_id, role_id))
role_permissions(role_id FK, permission_id FK, PK(role_id, permission_id))
refresh_tokens(id PK, user_id FK, token_hash, expires_at, revoked_at, created_at)
```

- Sin contraseñas en texto plano. Sin secretos en el repo.
- Roles iniciales sugeridos: `ADMIN`, `VENDEDOR`, `PRODUCCION`, `INVENTARIO` (**pendiente confirmar**).

## 2. Catálogo (producto + variante)

```text
categories(id PK, name UNIQUE, slug UNIQUE, parent_id FK self, is_active)

products(id PK, sku UNIQUE, name, description, category_id FK,
         is_active, created_at, updated_at)

product_variants(id PK, product_id FK, sku UNIQUE, size, color,
                 is_active,
                 UNIQUE(product_id, size, color))
product_images(id PK, product_id FK, variant_id FK NULL, url, position)
```

**Decisión confirmada:** el **stock pertenece a la VARIANTE** (modelo + talla + color), no al producto.

## 3. Inventario (unitario, por variante)

```text
inventory(id PK,
          variant_id FK UNIQUE,
          quantity INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
          updated_at)

inventory_movements(id PK,
          variant_id FK,
          movement_type TEXT CHECK (IN 'IN','OUT','ADJUSTMENT','SALE','PRODUCTION'),
          quantity INT NOT NULL,          -- signo según tipo
          reference_type TEXT,            -- 'sale', 'production_batch', ...
          reference_id,                   -- id del documento origen
          user_id FK,
          created_at)
```

- `inventory` es el **saldo actual** (1 fila por variante).
- `inventory_movements` es el **historial inmutable** (trazabilidad).

## 4. Telas (inventario fraccional)

```text
fabrics(id PK, name, color, composition, is_active)   -- catálogo de tela
fabric_suppliers(id PK, name, contact)                -- proveedores (opcional)

fabric_rolls(id PK,
          fabric_id FK,
          code UNIQUE,
          initial_meters NUMERIC(10,3) CHECK (initial_meters > 0),
          remaining_meters NUMERIC(10,3) CHECK (remaining_meters >= 0),
          unit_cost NUMERIC(12,2),     -- costo por metro
          supplier_id FK NULL,
          received_at,
          status TEXT CHECK IN ('AVAILABLE','DEPLETED','QUARANTINE'))

fabric_consumptions(id PK,
          roll_id FK,
          production_batch_id FK,
          meters NUMERIC(10,3) CHECK (meters > 0),
          created_by FK, created_at)

fabric_scraps(id PK,              -- merma
          roll_id FK, production_batch_id FK NULL,
          meters NUMERIC(10,3) CHECK (meters >= 0), reason, created_at)

fabric_remnants(id PK,            -- retazos (reutilizables)
          roll_id FK, production_batch_id FK NULL,
          meters NUMERIC(10,3) CHECK (meters >= 0), status, created_at)
```

## 5. Producción y talleres

```text
workshops(id PK, name, contact_name, phone, is_active, notes)

production_batches(id PK,
          code UNIQUE,
          product_variant_id FK,
          workshop_id FK NULL,
          planned_qty INT CHECK (> 0),
          produced_qty INT DEFAULT 0 CHECK (>= 0),
          status TEXT,                 -- extensible
          planned_start, planned_end, created_by, created_at)

production_stages(id PK,             -- catálogo configurable, NO hardcode
          code UNIQUE, name, sort_order, is_active)

production_batch_stages(id PK,       -- avance por lote
          batch_id FK, stage_id FK,
          status TEXT, started_at, finished_at, responsible_user_id FK,
          UNIQUE(batch_id, stage_id))
```

Flujo inicial: **Diseño → Confección → Estampado → Finalizado** (configurable).

## 6. Precios y tarifas

```text
price_lists(id PK, name, channel TEXT CHECK IN ('RETAIL','WHOLESALE'), is_active)

pricing_rules(id PK,
          variant_id FK NULL,          -- NULL = aplica a todos
          price_list_id FK,
          min_qty INT CHECK (>= 1),
          max_qty INT NULL,
          unit_price NUMERIC(12,2) CHECK (>= 0),
          priority INT DEFAULT 0,
          valid_from, valid_to)
```

El precio se **calcula en backend**. Las reglas se administran por datos, no con `if qty >= 12`.

## 7. Clientes

```text
customers(id PK,
          doc_type TEXT,               -- DNI/RUC/-
          doc_number TEXT,
          name, phone, email, address,
          customer_type TEXT CHECK IN ('RETAIL','WHOLESALE'),
          is_active, created_at)
```

## 8. Pedidos vs Ventas (confirmado: distintos)

```text
orders(id PK, code UNIQUE, customer_id FK,
       status TEXT,                        -- PENDIENTE, CONFIRMADO, EN_PRODUCCION, LISTO, ENTREGADO, CANCELADO
       total NUMERIC(12,2), notes, created_by, created_at)
order_items(id PK, order_id FK, variant_id FK, quantity INT, unit_price NUMERIC(12,2))

sales(id PK, code UNIQUE, customer_id FK,
      order_id FK NULL,                    -- vínculo opcional pedido->venta
      status TEXT,                         -- DRAFT, CONFIRMED, CANCELLED
      subtotal NUMERIC(12,2),
      discount NUMERIC(12,2) DEFAULT 0,
      tax_amount NUMERIC(12,2) DEFAULT 0,  -- hoy 0; extensible
      total NUMERIC(12,2),
      payment_method_id FK NULL,
      sold_by_user_id FK, created_at)

sale_items(id PK, sale_id FK, variant_id FK,
           quantity INT CHECK (> 0),
           unit_price NUMERIC(12,2),
           line_total NUMERIC(12,2))
```

**Relación pedido→venta:** un pedido puede generar una o más ventas. `sales.order_id` opcional. *Analizar si un pedido puede cubrirse en varias entregas (pendiente).*

## 9. Comprobantes (extensible, SIN lógica fiscal aún)

```text
receipts(id PK,
         sale_id FK,
         receipt_type TEXT,           -- BOLETA, FACTURA, NOTA_INTERNA (extensible)
         series TEXT, number TEXT,
         status TEXT,                 -- ISSUED, CANCELLED
         total NUMERIC(12,2),
         tax_amount NUMERIC(12,2) DEFAULT 0,
         issued_at, external_ref TEXT NULL,  -- futuro OSE/PSE
         UNIQUE(receipt_type, series, number))
```

Sin integración SUNAT. Campos listos para cuando se defina régimen y emisor electrónico.

## 10. Catálogos y auditoría

```text
payment_methods(id PK, code UNIQUE, name, is_active)
audit_logs(id PK, user_id FK, action, entity, entity_id,
           before JSONB NULL, after JSONB NULL, created_at, ip)
```

## 11. Trazabilidad (responde §7)

```text
¿De qué rollo salió la tela de un lote?
  fabric_consumptions.roll_id  +  production_batch_id

¿Metros originales / consumidos / restantes?
  fabric_rolls.initial_meters / SUM(consumptions.meters) / fabric_rolls.remaining_meters

¿Merma / retazos?
  fabric_scraps / fabric_remnants

¿Qué se fabricó y cuántas unidades?
  production_batches.product_variant_id + produced_qty

¿Cuánto costó?
  SUM(fabric_consumptions.meters * fabric_rolls.unit_cost) + otros insumos

¿Cuántas se vendieron?
  sale_items -> variant_id -> inventory_movements(reference = sale)
```

## 12. Decisiones PENDIENTES antes de implementar

1. **IDs:** ¿UUID v4 para negocio o todo BIGINT? (recomiendo UUID negocio + BIGINT logs)
2. **Tributación/comprobantes:** régimen, emisor electrónico, sistema de emisión.
3. **Roles definitivos** y matriz de permisos.
4. **Estados definitivos** de pedido, venta, lote.
5. **Métodos de pago** reales.
6. **¿Pedido cubrible en varias entregas/ventas?**
7. **¿Un rollo puede abastecer varios lotes?** (asumido sí)
8. **¿Costo por metro es único por rollo o varía?** (asumido único por rollo)
