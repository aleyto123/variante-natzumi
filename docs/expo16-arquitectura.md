# Expo 16 · Natzumi y Mathias

La versión del laboratorio permite administrar productos, categorías, precios y existencias. El cliente consulta el catálogo, registra un pedido y revisa su historial. El dueño gestiona el catálogo y el servidor comprueba sus permisos antes de aplicar cada cambio.

| Rol | Operaciones en Expo 16 |
| --- | --- |
| Dueño | Administra catálogo, existencias, pedidos, usuarios y auditoría. |
| Vendedor | Consulta existencias y ventas, y confirma o cierra pedidos web. |
| Operador logístico | Consulta y actualiza existencias por variante. |
| Cliente | Consulta el catálogo y administra su perfil y sus pedidos. |

## Arquitectura

```mermaid
flowchart LR
    N["Navegador"] -- HTTPS --> W["Next.js · tienda y panel"]
    W -- "/api/v1 · JSON y JWT" --> A["Express · API REST"]
    A -- SQL parametrizado --> P[("PostgreSQL · datos persistentes")]
    A -. consulta opcional .-> D["DeepSeek"]
```

En Render, Next.js y Express se ejecutan como procesos distintos dentro del mismo servicio Docker. Next.js recibe las peticiones públicas y reenvía `/api/v1` por la red local a Express. PostgreSQL está en su propio servicio y solo Express usa su conexión. En desarrollo, Docker Compose ejecuta los tres componentes en contenedores separados.

## Modelo entidad-relación

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : tiene
    ROLES ||--o{ USER_ROLES : identifica
    ROLES ||--o{ ROLE_PERMISSIONS : agrupa
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : asigna
    USERS ||--o{ REFRESH_TOKENS : utiliza
    USERS ||--o| SHOP_PROFILES : completa
    CATEGORIES ||--o{ PRODUCTS : clasifica
    PRODUCTS ||--o{ PRODUCT_VARIANTS : ofrece
    PRODUCT_VARIANTS ||--o| INVENTORY : registra
    PRODUCT_VARIANTS ||--o{ PRODUCT_PRICES : valora
    PRICE_LISTS ||--o{ PRODUCT_PRICES : agrupa
    USERS ||--o{ SHOP_ORDERS : registra
    SHOP_ORDERS ||--|{ SHOP_ORDER_ITEMS : contiene
    PRODUCT_VARIANTS |o--o{ SHOP_ORDER_ITEMS : referencia
```

Elegimos PostgreSQL porque los pedidos relacionan clientes, variantes, precios y existencias. Las claves foráneas mantienen esas relaciones. Los precios se guardan como decimales exactos y la transacción de compra descuenta existencias y registra el pedido de forma conjunta.

## Demostración

1. Entra como `dueno` y crea un producto con categoría, talla, color, precio y existencias. Abre el catálogo y comprueba que aparece.
2. Registra un cliente con datos ficticios. Añade el producto al carrito, registra el pedido y revisa «Mis pedidos».
3. Vuelve a la cuenta de dueño y comprueba las existencias de la variante. El dueño puede cambiar el producto y un cliente recibe HTTP 403 si intenta gestionarlo.

El reto de la migración fue conservar el contrato de la web al reemplazar la API. Se mantuvieron las rutas `/api/v1` y la estructura `data` y `meta`. Para los reintentos de compra, Express identifica cada solicitud por su UUID y reutiliza el comprobante si ya registró ese pedido. Los ajustes de catálogo y pedidos quedan en la auditoría de PostgreSQL.

## Despliegue

El Blueprint `render.yaml` crea el servicio web y PostgreSQL en la misma región. La comprobación de salud pasa por Next.js y Express y ejecuta una consulta a la base. Render genera `JWT_SECRET` y conecta `DATABASE_URL` a la base privada. En el primer arranque se crean las cuentas `dueno`, `vendedor` y `operador`. Sus contraseñas corresponden a `OWNER_PASSWORD`, `SELLER_PASSWORD` y `OPERATOR_PASSWORD` en el panel de Render. [Blueprints de Render](https://render.com/docs/infrastructure-as-code)

En la laptop, `iniciar.ps1` levanta la tienda en el puerto 3002. El `.env` local contiene la configuración y las contraseñas de las cuentas de demostración. Expo 16 usa una copia del respaldo activo para el trabajo local. En Render, la base nueva se inicializa con 10 productos, 378 unidades y 21 ventas simuladas. El archivo de demostración registra cantidades, fechas y montos de prueba.
