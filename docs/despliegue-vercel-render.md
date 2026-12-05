# Despliegue de Natzumi & Mathias: Vercel + Render + Railway

## Arquitectura

- **Vercel:** frontend Next.js, con la carpeta `frontend` como directorio raíz.
- **Render:** API Express definida en `render.yaml`.
- **Railway:** PostgreSQL persistente. Render se conecta por la URL pública TCP de Railway.
- El navegador llama a `/api/v1` en el mismo dominio de Vercel. Las rewrites de Next.js reenvían esas peticiones a la API pública de Render; las llamadas de renderizado del servidor usan esa misma API.
- Render recibe la URL de PostgreSQL en la variable secreta `DATABASE_URL`; Vercel nunca se conecta directamente a la base.
- Las imágenes nuevas se cargan a Cloudinary; Render solo conserva las imágenes estáticas incluidas en el despliegue. Configura las credenciales de Cloudinary únicamente como variables privadas de la API en Render.

## Preparar PostgreSQL en Railway

1. Crea el servicio PostgreSQL en Railway.
2. En la configuración de red de la base, habilita **Public Networking / TCP Proxy** y copia `DATABASE_PUBLIC_URL`. El `DATABASE_URL` interno de Railway no es accesible desde Render.
3. Antes de importar el respaldo anterior, inspecciona el esquema y confirma cómo se migrarán los datos. No restaures un dump desconocido directamente en la base conectada a la API.

## Desplegar la API en Render

1. Sube el código a GitHub y crea un **Blueprint** en Render usando el `render.yaml` de la raíz. Este Blueprint crea solo la API Express, no crea PostgreSQL.
2. En las variables del servicio Render, establece `DATABASE_URL` con el `DATABASE_PUBLIC_URL` de Railway.
3. Proporciona `OWNER_PASSWORD`: al menos 12 caracteres y no más de 72 bytes. Guárdala de forma segura; se usa para crear el usuario inicial `dueno` si la base está vacía.
4. Configura `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET` con los datos del Dashboard de Cloudinary. No uses estas variables en Vercel ni en variables `NEXT_PUBLIC_*`.
5. Render genera `JWT_SECRET`. Mantén las variables secretas solo en Render.
6. Cuando la API esté desplegada, confirma que `https://<servicio-api>.onrender.com/api/v1/health` responda correctamente.

El dueño podrá crear las cuentas de vendedor y operador desde la sección **Usuarios** de la aplicación; no hace falta definir contraseñas de demostración en Render.

## Desplegar el frontend en Vercel

1. Importa el mismo repositorio en Vercel y elige `frontend` como **Root Directory**. Vercel detectará Next.js; usa `npm ci` para instalar y `npm run build` para compilar.
2. Configura estas variables en los entornos de Vercel que vayas a usar:

   | Variable | Valor |
   | --- | --- |
   | `BACKEND_URL` | URL pública HTTPS del servicio Express en Render, por ejemplo `https://natzumi-expo16.onrender.com` |
   | `NEXT_PUBLIC_API_BASE_URL` | `/api/v1` |

3. Haz un nuevo deploy después de añadir o cambiar las variables. `BACKEND_URL` también determina el destino de las rewrites de Next.js durante la compilación.
4. Prueba el catálogo, el inicio de sesión y las rutas protegidas desde el dominio de Vercel.

No uses la URL interna de Render en Vercel: solo está disponible dentro de la red de Render. Mantén `DATABASE_URL`, `JWT_SECRET`, `OWNER_PASSWORD` y las credenciales de Cloudinary exclusivamente en Render; no las pongas en variables `NEXT_PUBLIC_*`.

## Base de datos existente

No subas el `.dump`, `.backup` ni credenciales de PostgreSQL al repositorio. Antes de restaurar el respaldo original, inspecciona su contenido y verifica que sus tablas sean compatibles con `backend-express/schema.sql`. Si proviene del proyecto original, puede requerir una migración o importación de datos; no lo restaures a ciegas sobre la base de producción.

La API crea el esquema y datos iniciales al iniciar si la base está vacía. Al iniciar sobre la base original, conserva sus tablas históricas, agrega `users.avatar_id` y convierte el código de barras generado en un campo que Express pueda actualizar. Antes de conectar Railway, debe probarse la restauración del dump y el arranque de Express en una instancia local temporal. Haz una copia de seguridad antes de cualquier cambio.
