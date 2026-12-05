# API REST — Línea Kids Matías

> Estado: **FASE 3 — Diseño (pendiente de aprobación).**
> No es código de producción. Prefijo global: `/api/v1`.
> La API es el **contrato del dominio** (sirve a WEB y, a futuro, a Android).

## 0. Convenciones transversales

### Formato de respuestas (§17)
Éxito:
```json
{ "data": { }, "meta": { } }
```
Error:
```json
{ "error": { "code": "INSUFFICIENT_STOCK", "message": "No existe stock suficiente para completar la operación." } }
```

### Códigos HTTP (§30)
`200, 201, 204, 400, 401, 403, 404, 409, 422, 429, 500`.
Nunca se exponen stack traces, SQL, credenciales ni detalles internos.

### Paginación (listados)
Query: `?page=1&page_size=20` (máx. 100).
`meta` incluye: `page, page_size, total_items, total_pages`.

### Filtros / orden
`?search=`, campos específicos por recurso; `?sort=-created_at`.
Siempre parámetros explícitos, nunca SQL crudo desde el cliente.

### Auth
`Authorization: Bearer <access_token>` para todo endpoint protegido.
Roles y permisos **verificados en backend** (§23). Público = sin token.

### Idempotencia (operaciones críticas)
Header `Idempotency-Key` en `POST /sales` y `POST /production/batches/{id}/fabric-consumption` para evitar dobles registros por reintentos.

### Errores de dominio conocidos
`INSUFFICIENT_STOCK`, `SKU_ALREADY_EXISTS`, `VARIANT_NOT_FOUND`, `ROLL_INSUFFICIENT_METERS`,
`INVALID_STATE_TRANSITION`, `UNAUTHORIZED`, `FORBIDDEN`, `TOKEN_EXPIRED`,
`VALIDATION_ERROR`, `CONFLICT_VERSION`, `RATE_LIMITED`.

---

## 1. Autenticación (`/auth`) — público

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| POST | `/auth/login` | público | Login; devuelve access + refresh |
| POST | `/auth/refresh` | refresh token | Renueva access token |
| POST | `/auth/logout` | access | Revoca refresh token |
| GET | `/auth/me` | access | Usuario y permisos actuales |

`POST /auth/login` → 200 `data: { access_token, refresh_token, expires_in, user }` · 401 `INVALID_CREDENTIALS` · 429 `RATE_LIMITED`.
`POST /auth/refresh` → 401 `TOKEN_EXPIRED` / `TOKEN_REVOKED`.
> Decisión pendiente: cookies HttpOnly vs storage — se define en FASE 6.

---

## 2. Usuarios, roles y permisos (`/users`, `/roles`)

| Método | Ruta | Permiso | Descripción |
|---|---|---|---|
| GET | `/users` | `users:read` | Listar |
| POST | `/users` | `users:write` | Crear |
| PATCH | `/users/{id}` | `users:write` | Actualizar |
| PATCH | `/users/{id}/status` | `users:write` | Activar/desactivar (no DELETE) |
| GET | `/roles` | `users:read` | Listar roles |
| POST | `/roles` | `users:write` | Crear rol |
| PUT | `/roles/{id}/permissions` | `users:write` | Asignar permisos |

> Roles definitivos y matriz de permisos: **PENDIENTE** (§12 del modelo de datos).

---

## 3. Catálogo

### Categorías `/categories`
| Método | Ruta | Permiso |
|---|---|---|
| GET | `/categories` | público |
| POST | `/categories` | `catalog:write` |
| PATCH | `/categories/{id}` | `catalog:write` |

### Productos `/products`
| Método | Ruta | Permiso | Notas |
|---|---|---|---|
| GET | `/products` | público | `search`, `category_id`, `is_active` |
| GET | `/products/{id}` | público | Incluye variantes e imágenes |
| POST | `/products` | `catalog:write` | 409 `SKU_ALREADY_EXISTS` |
| PATCH | `/products/{id}` | `catalog:write` | |

### Variantes `/products/{id}/variants`
| Método | Ruta | Permiso | Notas |
|---|---|---|---|
| GET | `/products/{id}/variants` | público | |
| POST | `/products/{id}/variants` | `catalog:write` | UNIQUE(product, size, color) → 409 |
| PATCH | `/variants/{id}` | `catalog:write` | |
| DELETE | `/variants/{id}` | `catalog:write` | Solo si no tiene stock/movimientos → 409 `CONFLICT` |

---

## 4. Inventario (unitario por variante)

| Método | Ruta | Permiso | Notas |
|---|---|---|---|
| GET | `/inventory` | `inventory:read` | Saldo por variante |
| GET | `/inventory/{variant_id}` | `inventory:read` | |
| GET | `/inventory/movements` | `inventory:read` | Filtros por variante/tipo/fecha |
| POST | `/inventory/adjustments` | `inventory:write` | Ajuste manual auditado |

- **El cliente NUNCA setea `quantity` directamente.** Solo se ajusta vía operación de dominio (§8).
- `POST /inventory/adjustments` body: `{ variant_id, new_quantity, reason }` → valida, registra `inventory_movements` tipo `ADJUSTMENT`, bloquea fila, transaccional.

---

## 5. Telas (fraccional) `/fabrics`, `/fabric-rolls`

| Método | Ruta | Permiso | Notas |
|---|---|---|---|
| GET | `/fabrics` | `inventory:read` | Catálogo |
| POST | `/fabrics` | `inventory:write` | |
| GET | `/fabric-rolls` | `inventory:read` | Filtros por fabric/status |
| GET | `/fabric-rolls/{id}` | `inventory:read` | Incluye consumos, mermas, retazos |
| POST | `/fabric-rolls` | `inventory:write` | Alta de rollo con `initial_meters` |
| PATCH | `/fabric-rolls/{id}` | `inventory:write` | Solo metadatos; NO `remaining_meters` directo |

`remaining_meters` se modifica **solo** por consumo/merma/ajuste de dominio.

---

## 6. Producción `/production/batches`

| Método | Ruta | Permiso | Notas |
|---|---|---|---|
| GET | `/production/batches` | `production:read` | Filtros por estado/variante/taller |
| GET | `/production/batches/{id}` | `production:read` | Detalle + etapas + consumos |
| POST | `/production/batches` | `production:write` | Crea lote |
| PATCH | `/production/batches/{id}` | `production:write` | Metadatos |
| POST | `/production/batches/{id}/fabric-consumption` | `production:write` | **Operación de dominio** (abajo) |
| POST | `/production/batches/{id}/stages/{stage_id}/complete` | `production:write` | Avanza etapa |
| POST | `/production/batches/{id}/finish` | `production:write` | Cierra lote → incrementa inventario |
| POST | `/production/batches/{id}/cancel` | `production:write` | 409 si ya finalizado |

### `POST /production/batches/{id}/fabric-consumption` (§38)
Body:
```json
{ "roll_id": "uuid", "meters": "18.300", "scrap_meters": "1.200", "remnant_meters": "0.000", "reason": "" }
```
Proceso transaccional:
```text
BEGIN
  LOCK fabric_roll (FOR UPDATE)
  validar meters <= remaining_meters  -> si no: 409 ROLL_INSUFFICIENT_METERS
  crear fabric_consumption
  decrementar remaining_meters
  si scrap/remnant: crear fabric_scrap / fabric_remnant
  si rollo queda en 0: status = DEPLETED
  audit_log
COMMIT
```
> Idempotente con `Idempotency-Key`.

### `POST /production/batches/{id}/finish`
Body: `{ "produced_qty": 100 }`
```text
BEGIN
  validar status != FINALIZADO  -> si no: 409 INVALID_STATE_TRANSITION
  set produced_qty, status = FINALIZADO
  upsert inventory(product_variant_id) += produced_qty
  inventory_movement(type=PRODUCTION, reference=batch)
  audit_log
COMMIT
```

### Catálogo de etapas `/production/stages`
| Método | Ruta | Permiso |
|---|---|---|
| GET | `/production/stages` | `production:read` |
| POST | `/production/stages` | `production:write` |

---

## 7. Talleres `/workshops`

| Método | Ruta | Permiso |
|---|---|---|
| GET | `/workshops` | `production:read` |
| GET | `/workshops/{id}` | `production:read` |
| POST | `/workshops` | `production:write` |
| PATCH | `/workshops/{id}` | `production:write` |

Incluye conteo de lotes enviados/recibidos.

---

## 8. Precios y tarifas `/pricing`

| Método | Ruta | Permiso | Notas |
|---|---|---|---|
| GET | `/pricing/lists` | `pricing:read` | Listas (RETAIL/WHOLESALE) |
| POST | `/pricing/lists` | `pricing:write` | |
| GET | `/pricing/rules` | `pricing:read` | Reglas por cantidad |
| POST | `/pricing/rules` | `pricing:write` | |
| PATCH | `/pricing/rules/{id}` | `pricing:write` | |
| POST | `/pricing/quote` | público/auth | **Calcula precio en backend** |

### `POST /pricing/quote` (§13)
Body: `{ "variant_id": "uuid", "quantity": 12, "channel": "WHOLESALE" }`
Respuesta: `data: { unit_price, subtotal, applied_rule_id }`
El frontend **nunca** calcula precios finales.

---

## 9. Pedidos `/orders`

| Método | Ruta | Permiso | Notas |
|---|---|---|---|
| GET | `/orders` | `orders:read` | |
| GET | `/orders/{id}` | `orders:read` | |
| POST | `/orders` | `orders:write` | estado inicial `PENDIENTE` |
| PATCH | `/orders/{id}` | `orders:write` | metadatos |
| POST | `/orders/{id}/status` | `orders:write` | Transición validada |

Estados: `PENDIENTE, CONFIRMADO, EN_PRODUCCION, LISTO, ENTREGADO, CANCELADO` (**pendiente confirmar**).
Transición inválida → 409 `INVALID_STATE_TRANSITION`.

---

## 10. Ventas `/sales` — operación de dominio (§14, §18)

| Método | Ruta | Permiso | Notas |
|---|---|---|---|
| GET | `/sales` | `sales:read` | |
| GET | `/sales/{id}` | `sales:read` | |
| POST | `/sales` | `sales:write` | **Operación de dominio** (abajo) |
| POST | `/sales/{id}/cancel` | `sales:write` | Reversa inventario; 409 si ya cancelada |

### `POST /sales`
Body:
```json
{
  "customer_id": "uuid",
  "order_id": "uuid|null",
  "channel": "RETAIL|WHOLESALE",
  "payment_method_id": "uuid|null",
  "items": [ { "variant_id": "uuid", "quantity": 3 } ]
}
```
Proceso transaccional:
```text
BEGIN
  validar permisos, cliente, items
  calcular precios (pricing service) + subtotal/discount/tax/total
  LOCK inventory (FOR UPDATE) de cada variante
  validar stock  -> si no: 409 INSUFFICIENT_STOCK  (ROLLBACK)
  crear sale + sale_items
  decrementar inventory por variante
  crear inventory_movements(type=SALE, reference=sale)
  audit_log
COMMIT
```
- Precios y totales los calcula el backend. El cliente solo envía `variant_id` + `quantity`.
- `tax_amount` = 0 hoy (tributación pendiente).

---

## 11. Comprobantes `/receipts` (extensible, SIN fiscal aún)

| Método | Ruta | Permiso | Notas |
|---|---|---|---|
| GET | `/receipts` | `sales:read` | |
| GET | `/receipts/{id}` | `sales:read` | |
| POST | `/receipts` | `sales:write` | Genera comprobante **interno** |
| POST | `/receipts/{id}/cancel` | `sales:write` | |

`receipt_type`: `BOLETA | FACTURA | NOTA_INTERNA` (extensible). `external_ref` reservado para futuro OSE/PSE.
> **No implementar integración SUNAT** hasta definir régimen, emisor electrónico y sistema de emisión.

---

## 12. Auditoría `/audit-logs`

| Método | Ruta | Permiso |
|---|---|---|
| GET | `/audit-logs` | `audit:read` |

Solo lectura. Filtros por usuario/entidad/acción/fecha.

---

## 13. Matriz resumida de permisos (propuesta)

| Permiso | ADMIN | VENDEDOR | PRODUCCION | INVENTARIO |
|---|---|---|---|---|
| `users:read/write` | ✓ | – | – | – |
| `catalog:write` | ✓ | – | – | – |
| `inventory:read` | ✓ | ✓ | ✓ | ✓ |
| `inventory:write` | ✓ | – | – | ✓ |
| `pricing:write` | ✓ | – | – | – |
| `orders:read/write` | ✓ | ✓ | ✓ | – |
| `sales:read/write` | ✓ | ✓ | – | – |
| `production:read/write` | ✓ | – | ✓ | – |
| `audit:read` | ✓ | – | – | – |

> **PENDIENTE revisar con el negocio.**

---

## 14. Decisiones pendientes que afectan la API

1. Roles/permisos definitivos (matriz §13).
2. Estado de pedidos y su flujo real.
3. Cookies HttpOnly vs storage para tokens (FASE 6).
4. Idempotencia obligatoria u opcional.
5. Tributación/comprobantes (bloquea `/receipts` "real").
6. ¿`/pricing/quote` público o autenticado?
