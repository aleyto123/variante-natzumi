# Cuentas y operación web

La tienda pública sigue disponible sin cuenta. El registro crea exclusivamente clientes. Para registrar un pedido se pide iniciar sesión y completar celular y dirección. El servidor calcula el importe con la lista MINORISTA; no acepta precios del navegador ni aplica el descuento de muestra del 5%.

## Acceso local

- Página: `http://127.0.0.1:3002/login`.
- Cuenta inicial: `dueno`, con la contraseña definida en `LKM_SEED_OWNER_PASSWORD`.
- En Perfil se puede cambiar la contraseña. El bootstrap no restablece contraseñas existentes.
- Dueño: administra catálogo, existencias, pedidos, usuarios y auditoría.
- Vendedor: consulta existencias y pedidos, y realiza operaciones de venta.
- Operador logístico: consulta y actualiza existencias. No administra cuentas.
- Cliente: perfil e historial propio; no accede a operaciones del personal.

El dueño crea vendedores y operadores en Usuarios, con contraseñas de al menos ocho caracteres. Puede cambiar su rol o desactivarlos. Express vuelve a comprobar permisos y estado de la cuenta en cada petición.

## Preparación local

Desde la raíz del proyecto, abre Docker Desktop y ejecuta:

```powershell
.\iniciar.ps1
```

El script levanta PostgreSQL, Express y Next.js con Docker Compose. Express prepara el esquema y carga los datos de demostración al iniciar una base vacía. La contraseña del usuario inicial se guarda en `LKM_SEED_OWNER_PASSWORD` dentro del `.env` local.

## Aplicación móvil

Si se conecta un cliente móvil, debe consumir la API Express bajo `/api/v1`; compartir PostgreSQL no conecta automáticamente las aplicaciones. El cliente no debe acceder directamente a la base de datos.

## Verificación

Comprueba el estado de la API en `http://localhost:8002/api/v1/health` y compila el frontend ejecutando `npm run build` desde `frontend`.
