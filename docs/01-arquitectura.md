# Diseño inicial de Línea Kids Matías

La versión de Expo 16 se describe en la [arquitectura vigente de Next.js, Express y PostgreSQL](expo16-arquitectura.md#arquitectura-de-despliegue-en-render).

Este documento conserva el diseño inicial del sistema de producción e inventario.

## 1. Principios rectores

- **Monolito modular** (no microservicios): un solo deploy de API, organizado por módulos de dominio.
- **La API es el contrato del dominio**, no la UI. Sirve a WEB hoy y a Android después sin duplicar lógica.
- **PostgreSQL es la fuente de verdad.** Next.js nunca toca la BD.
- **Nada de CRUDs tontos:** ventas, producción y consumo de tela son operaciones de dominio transaccionales.
- **Extensible donde aún no hay decisión:** tributación, comprobantes, estados, flujo de producción, tarifas.

## 2. Estructura del backend (por dominio)

```text
backend/
├── app/
│   ├── main.py
│   ├── core/            # config, security, errors, logging
│   ├── db/              # base declarativa, session/engine, pool
│   ├── shared/          # utilidades de dominio (money, pagination, responses)
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── customers/
│   │   ├── catalog/     # products, variants, categories
│   │   ├── inventory/   # stock por variante + movimientos
│   │   ├── fabric/      # rollos, consumos, mermas, retazos
│   │   ├── production/  # lotes, etapas, talleres
│   │   ├── pricing/     # reglas de tarifas
│   │   ├── orders/      # pedidos
│   │   ├── sales/       # ventas
│   │   ├── receipts/    # comprobantes (extensible)
│   │   └── audit/
│   └── api/v1/router.py
├── alembic/             # migraciones (se versionan)
├── tests/               # unit / integration / api
├── pyproject.toml
└── alembic.ini
```

Cada módulo agrupa internamente: `models.py`, `schemas.py`, `repository.py`, `service.py`, `router.py`, `exceptions.py`.

**Justificación:** con ~12 dominios acoplados por trazabilidad, agrupar por dominio evita "cajones de sastre". Las capas internas existen solo cuando aportan.

## 3. Flujo de datos

```text
Cliente (Next.js / Android)
        │  HTTPS + JSON
        ▼
   /api/v1/...  (routers)
        ▼
   Service (lógica de dominio + TRANSACCIÓN)
        ▼
   Repository (queries)
        ▼
   SQLAlchemy / PostgreSQL
```

- Middlewares transversales: CORS, rate limiting, request-id, logging, manejo global de errores, headers de seguridad.
- El **Service** es dueño de la unidad de trabajo; el **Repository** solo ejecuta queries en la sesión activa.

## 4. Flujo crítico — VENTA

```text
POST /api/v1/sales
1. Validar cliente, items, permisos
2. Calcular precios (pricing service; nunca en frontend)
3. BEGIN
   a. LOCK filas de inventario por variante (SELECT ... FOR UPDATE)
   b. Verificar stock -> si no alcanza: ROLLBACK + 409 INSUFFICIENT_STOCK
   c. Crear sale + sale_items
   d. Descontar inventario
   e. Registrar inventory_movements
   f. Registrar audit_log
   g. COMMIT
```

Invariante `stock >= 0` reforzado en BD con `CHECK`, no solo en el service.

## 5. Flujo crítico — PRODUCCIÓN / CONSUMO DE TELA

```text
production_batch
  ├─ stages configurables: Diseño -> Confección -> Estampado -> Finalizado
  ├─ fabric_consumption  (rollo, metros)  -> descuenta fabric_roll
  ├─ fabric_scrap        (merma)
  ├─ retazos
  └─ producción final    -> incrementa inventory de la variante
```

El flujo de etapas NO se hardcodea: es una entidad configurable con orden.

## 6. Decisiones pendientes (marcadas, §39)

| Decisión | Estado | Cómo queda preparado |
|---|---|---|
| IGV / régimen / SUNAT | **PENDIENTE** | `sales` con subtotal/tax/total desacoplados; `receipts` sin lógica fiscal |
| Comprobantes electrónicos | **PENDIENTE** | entidad `receipts` con `type`/`status` extensibles |
| Estados definitivos por dominio | **PENDIENTE** | catálogos/enums extensibles |
| Métodos de pago | **PENDIENTE** | catálogo `payment_methods` |
| Umbrales y precios de tarifas | **PENDIENTE** | `pricing_rules` administrables |
