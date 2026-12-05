# Diseño inicial de Línea Kids Matías

La versión de Expo 16 se describe en la [arquitectura vigente de Next.js, Express y PostgreSQL](expo16-arquitectura.md).

Este documento conserva el diseño conceptual inicial del sistema de producción e inventario. No representa la estructura ejecutable de Expo 16; el backend actual está en `backend-express`.

## 1. Principios rectores

- **Monolito modular** (no microservicios): un solo deploy de API, organizado por módulos de dominio.
- **La API es el contrato del dominio**, no la UI. Sirve a WEB hoy y a Android después sin duplicar lógica.
- **PostgreSQL es la fuente de verdad.** Next.js nunca toca la BD.
- **Nada de CRUDs tontos:** ventas, producción y consumo de tela son operaciones de dominio transaccionales.
- **Extensible donde aún no hay decisión:** tributación, comprobantes, estados, flujo de producción, tarifas.

## 2. Estructura actual de Expo 16

```text
backend-express/
├── server.js       # Express, middlewares y rutas
├── auth.js         # autenticación y permisos
├── catalog.js      # catálogo e inventario de productos
├── shop.js         # tienda y pedidos
├── staff.js        # cuentas de personal y auditoría
├── operations.js   # operaciones del panel
├── db.js           # PostgreSQL y datos iniciales
└── schema.sql
```

La propuesta inicial planteaba separar los dominios en módulos. La implementación de Expo 16 conserva una API Express única y expone las rutas bajo `/api/v1`.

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
   consultas parametrizadas / PostgreSQL
```

- Express valida solicitudes, autenticación y permisos antes de acceder a PostgreSQL.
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
