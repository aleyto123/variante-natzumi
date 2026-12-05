# Despliegue en Vercel con Services

Configuracion propuesta, pendiente de confirmacion del propietario.

## Servicios y rutas

- Root Directory del proyecto Vercel: `./`. Preset: Services.
- `backend`: FastAPI en `backend`, entrypoint `app.main:app`. `backend/.python-version` fija Python 3.12, soportado por Vercel; la CLI local tambien necesita 3.12 disponible.
- `frontend`: Next.js en `frontend`.
- `/api/(.*)` entra al backend sin quitar el prefijo; los endpoints conservan `/api/v1`.
- El resto de rutas entra al frontend. `/admin` conserva su autenticacion y los permisos del backend.
- Ambos servicios tienen acceso publico por esas rutas. No se publica `/health`, `/docs` ni `/openapi.json` del backend.
- El frontend declara el binding hacia backend: `BACKEND_URL`. Vercel lo genera; NO crearlo como variable manual ni como NEXT_PUBLIC.
- El navegador usa `/api/v1` en el mismo dominio. Las consultas SSR usan el binding en funciones Node, nunca en middleware ni durante builds. El detalle `/catalogo/[id]` se resuelve en runtime.

## Variables de Vercel

Definir los valores reales en Settings > Environment Variables, para los entornos que se vayan a desplegar:

| Variable | Valor / uso |
| --- | --- |
| `LKM_DATABASE_URL` | PostgreSQL externo, URL SQLAlchemy `postgresql+psycopg://...`, con TLS segun el proveedor |
| `LKM_JWT_SECRET` | Secreto aleatorio fuerte, distinto por entorno; no usar el valor de ejemplo |
| `LKM_ENVIRONMENT` | `production` en produccion |
| `LKM_DEBUG` | `false` |
| `LKM_API_V1_PREFIX` | `/api/v1` (o dejar el valor por defecto) |
| `LKM_CORS_ORIGINS` | Origen HTTPS real si hay clientes desde otro dominio; las llamadas web del mismo dominio no requieren CORS |

No definir `BACKEND_URL` manualmente. Quitar cualquier `NEXT_PUBLIC_API_BASE_URL` antiguo que apunte a localhost; dejarla sin definir o usar `/api/v1`. No configurar `BACKEND_DEV_URL` en Vercel.

Vercel no proporciona PostgreSQL por declarar estos servicios. Falta conectar una base externa, aplicar las migraciones existentes y crear las cuentas necesarias. La conexion real y las migraciones no se ejecutan en el build ni automaticamente al iniciar una funcion. Preparar entornos separados de preview y produccion para evitar pruebas sobre datos reales.

## Validacion local

Si `backend/.venv` fue creado con Python 3.10/3.11, la CLI lo reutiliza: preparar un entorno 3.12 antes de probar Services. `.python-version` fija la version de despliegue, pero no convierte un entorno virtual existente.

Con Vercel CLI actualizado: `vercel dev -L` desde la raiz ejecuta ambos servicios e inyecta bindings. Las variables reales de desarrollo deben estar configuradas localmente; no versionarlas.

Alternativa sin Vercel CLI: iniciar FastAPI con `uvicorn app.main:app --port 8000` desde backend y `npm run dev` desde frontend. Next reenvia `/api/*` al backend local; `BACKEND_DEV_URL` permite cambiar su origen. El fallback local SSR usa ese mismo origen.

Comprobar la portada, el catalogo, `/api/v1/auth/me` (401 sin token) y el login con una cuenta de prueba. `/health` del backend es solo interno en esta propuesta y su respuesta no verifica la conexion a PostgreSQL.

## Publicacion pendiente

1. Confirmar nombres, rutas publicas y binding del `vercel.json`.
2. Revisar/actualizar Next.js 14.2.35, que esta fuera de soporte, antes de produccion.
3. Configurar PostgreSQL, secreto JWT y los entornos en Vercel.
4. Subir los cambios a GitHub cuando el propietario autorice commit y push. Importar la rama `main`, Root Directory `./`, preset Services.
5. Desplegar y revisar los logs de ambos servicios. La compilacion local no garantiza el resultado del despliegue en Vercel.

Referencias: https://vercel.com/docs/services, https://vercel.com/docs/services/routing, https://vercel.com/docs/services/bindings, https://vercel.com/docs/frameworks/backend/fastapi

## Verificacion realizada

- `npm run build`: compilacion, lint y TypeScript correctos.
- Pruebas API existentes: 3 correctas (salud, 404 y 401 sin token).
- Instalacion limpia con Python 3.12: detectada y corregida la dependencia de validacion de correos (`pydantic[email]`).
- Vercel CLI 64.0.2, `vercel dev -L` en copia temporal sin secretos: portada HTTP 200; API publica `/api/v1/auth/me` HTTP 401 esperado; consulta desde una funcion Next mediante el binding inyectado HTTP 401 esperado.
- Comprobaciones de URL SSR/navegador, token JWT, prefijo del binding y fallo explicito si falta en Vercel: correctas.
- No se ha probado conexion a PostgreSQL ni login con cuenta real, ni se ha desplegado a Vercel Cloud. La publicacion en GitHub se realiza por indicacion del propietario.
