# Expo 16 · Natzumi y Mathias

La versión del laboratorio permite administrar productos, categorías, precios y existencias. El cliente consulta el catálogo, registra un pedido y revisa su historial. El dueño gestiona el catálogo y el servidor comprueba sus permisos antes de aplicar cada cambio.

| Rol | Operaciones en Expo 16 |
| --- | --- |
| Dueño | Administra catálogo, existencias, pedidos, usuarios y auditoría. |
| Vendedor | Consulta existencias y ventas, y confirma o cierra pedidos web. |
| Operador logístico | Consulta y actualiza existencias por variante. |
| Cliente | Consulta el catálogo y administra su perfil y sus pedidos. |

## Arquitectura de despliegue en Render

```mermaid
flowchart LR
    G["GitHub · variante-natzumi / main"]
    N["Navegador · clientes y trabajadores"]
    D["DeepSeek · consultas opcionales"]
    subgraph R["Render · región Oregon"]
        E["Entrada pública · HTTPS en onrender.com"]
        subgraph S["Servicio web Docker · natzumi-expo16"]
            W["Next.js · tienda y panel · puerto 10000"]
            A["Express · JavaScript en Node.js · puerto 8000"]
        end
        P[("PostgreSQL 17 · natzumi-expo16-db")]
    end
    G -. "Blueprint render.yaml · imagen Dockerfile.expo" .-> S
    N -->|"HTTPS"| E
    E -->|"Puerto del servicio"| W
    W -->|"HTTP local · 127.0.0.1:8000 · /api/v1"| A
    A -->|"Red privada · DATABASE_URL · SQL parametrizado"| P
    A -. "HTTPS · DEEPSEEK_API_KEY" .-> D
```

- Next.js y Express se ejecutan como dos procesos del mismo servicio Docker. El navegador usa la URL HTTPS de la tienda y Next.js reenvía `/api/v1` a Express dentro del contenedor.
- Express verifica los JWT y los permisos, calcula los importes y actualiza PostgreSQL. La base tiene el acceso por Internet bloqueado en `render.yaml` y se conecta a Express por la red privada de Render.
- `/api/v1/health` comprueba la ruta completa. Una solicitud entra por Next.js, llega a Express y ejecuta `SELECT 1` en PostgreSQL.
- El Blueprint genera las contraseñas de demostración y el secreto JWT como variables del servicio. DeepSeek se activa al agregar su clave como variable de entorno.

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

## Publicar en Render

1. Inicia sesión en Render y conecta GitHub con acceso a `aleyto123/variante-natzumi`. [Conectar GitHub](https://render.com/docs/git-provider)
2. En el panel, elige **New → Blueprint** y pulsa **Connect** junto al repositorio. Selecciona la rama `main` y el archivo `render.yaml` de la raíz. [Crear un Blueprint](https://render.com/docs/infrastructure-as-code)
3. Confirma que Render va a crear el servicio web `natzumi-expo16` y la base `natzumi-expo16-db` con plan **Free**. Pulsa **Deploy Blueprint**.
4. Abre la URL `onrender.com` que aparece en el servicio cuando el despliegue termine. Añade `/api/v1/health` para comprobar que la web, la API y la base responden. [Abrir la aplicación publicada](https://render.com/docs/your-first-deploy#6-open-your-app)
5. En **Environment** del servicio, consulta `OWNER_PASSWORD`, `SELLER_PASSWORD` u `OPERATOR_PASSWORD` para entrar como `dueno`, `vendedor` u `operador`. En el primer arranque se crean esas cuentas.
6. Si vas a mostrar Nami con IA, agrega `DEEPSEEK_API_KEY` en **Environment** y selecciona **Save and deploy**. [Variables de entorno](https://render.com/docs/configure-environment-variables)

El primer arranque en Render inicializa la base con 10 productos, sus fotos, 378 unidades y 21 ventas simuladas. La base del plan Free tiene una vigencia de 30 días. [Límites del plan gratuito](https://render.com/docs/free#free-postgres)

## Ejecutar localmente en equipo

1. Extrae el ZIP del equipo o clona el repositorio.
2. Abre Docker Desktop. Desde la raíz del proyecto en PowerShell, ejecuta `.\iniciar.ps1`.
3. Abre [la tienda local](http://localhost:3002). El script crea el `.env` local con credenciales propias y la API inicializa los datos de demostración en PostgreSQL. Para entrar como `dueno`, consulta `LKM_SEED_OWNER_PASSWORD` en ese archivo.
