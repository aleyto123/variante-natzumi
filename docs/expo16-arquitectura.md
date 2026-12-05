# Expo 16 · Natzumi y Mathias

La versión del laboratorio permite administrar productos, categorías, precios y existencias. El cliente consulta el catálogo, registra un pedido y revisa su historial. El dueño gestiona el catálogo y el servidor comprueba sus permisos antes de aplicar cada cambio.

| Rol | Operaciones en Expo 16 |
| --- | --- |
| Dueño | Administra catálogo, existencias, pedidos, usuarios y auditoría. |
| Vendedor | Consulta existencias y ventas, y confirma o cierra pedidos web. |
| Operador logístico | Consulta y actualiza existencias por variante. |
| Cliente | Consulta el catálogo y administra su perfil y sus pedidos. |

## Arquitectura de despliegue en Vercel, Render y Railway

```mermaid
flowchart LR
    G["GitHub · variante-natzumi / main"]
    N["Navegador · clientes y trabajadores"]
    D["DeepSeek · consultas opcionales"]
    C["Cloudinary · imágenes de productos"]
    subgraph V["Vercel"]
        W["Frontend Next.js"]
        RW["Rewrite /api/*"]
    end
    subgraph R["Render · región Oregon"]
        A["API Express · Node.js"]
    end
    subgraph T["Railway"]
        P[("PostgreSQL")]
    end
    G -. "Deploy frontend" .-> W
    G -. "Blueprint render.yaml" .-> A
    N -->|"HTTPS"| W
    W --> RW
    RW -->|"/api/v1 · HTTPS"| A
    A -->|"DATABASE_URL · TCP Proxy público"| P
    A -->|"HTTPS · API Secret solo en Express"| C
    A -. "HTTPS · DEEPSEEK_API_KEY" .-> D
```

- Vercel sirve el frontend. Next.js reenvía `/api/v1` a la URL pública HTTPS de Express en Render.
- Express verifica los JWT y los permisos, y se conecta a PostgreSQL en Railway mediante su `DATABASE_PUBLIC_URL`, guardada en Render como `DATABASE_URL`.
- Railway publica la base mediante TCP Proxy para que Render pueda conectarse; la URL y credenciales no se exponen al frontend.
- El usuario inicial `dueno` se configura con `OWNER_PASSWORD`; el dueño crea vendedores y operadores desde Usuarios.
- Express carga las imágenes nuevas a Cloudinary y guarda en PostgreSQL su URL segura y su identificador de eliminación. Las credenciales de Cloudinary permanecen en el servidor.
- Las variables necesarias y el procedimiento completo están en [la guía de despliegue Vercel + Render + Railway](despliegue-vercel-render.md).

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

## Publicar

Sigue los pasos de [la guía de despliegue Vercel + Render + Railway](despliegue-vercel-render.md). Antes de conectar la API, revisa la nota sobre la base original si necesitas conservar sus datos.

## Ejecutar localmente en equipo

1. Extrae el ZIP del equipo o clona el repositorio.
2. Abre Docker Desktop. Desde la raíz del proyecto en PowerShell, ejecuta `.\iniciar.ps1`.
3. Abre [la tienda local](http://localhost:3002). El script crea el `.env` local con credenciales propias y la API inicializa los datos de demostración en PostgreSQL. Para entrar como `dueno`, consulta `LKM_SEED_OWNER_PASSWORD` en ese archivo.
