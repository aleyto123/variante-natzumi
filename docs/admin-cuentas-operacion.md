# Cuentas y operación web

La tienda pública sigue disponible sin cuenta. El registro crea exclusivamente clientes. Para registrar un pedido se pide iniciar sesión y completar celular y dirección. El servidor calcula el importe con la lista MINORISTA; no acepta precios del navegador ni aplica el descuento de muestra del 5%.

## Acceso local

- Página: `http://127.0.0.1:3000/login`.
- Cuenta inicial: `dueno`, con la contraseña definida en `LKM_SEED_OWNER_PASSWORD`.
- En Perfil se puede cambiar la contraseña. El bootstrap no restablece contraseñas existentes.
- Dueño: todas las funciones, estadísticas, clientes, precios y gestión de personal.
- Vendedor: caja, pedidos y consulta de almacén. No crea personal ni modifica producción.
- Operador logístico: confecciones, compras, telas, cortes, almacén y consulta de pedidos. No confirma ventas ni administra cuentas.
- Cliente: perfil e historial propio; no accede a operaciones del personal.

El dueño crea vendedores y operadores en Usuarios, con contraseñas de al menos ocho caracteres. Puede cambiar su rol o desactivarlos. El backend vuelve a comprobar permisos y estado de la cuenta en cada petición.

## Preparación de otra instalación

Desde `backend`, con las variables de PostgreSQL configuradas:

```powershell
python -m alembic upgrade head
python -m app.modules.auth.seed
python -m app.modules.catalog.bootstrap_reference
```

El último comando carga los productos y precios de referencia entregados para el frontend. No reemplaza productos existentes ni genera stock, ventas, compras o estadísticas ficticias. Para crear al dueño, define `LKM_SEED_OWNER_PASSWORD` con al menos 12 caracteres antes de ejecutar el seed.

El catálogo público utiliza los precios por variante de PostgreSQL. Las categorías de la referencia distinguen `girls-` y `boys-` en su slug. Las fotos son las imágenes locales de presentación existentes; los nuevos productos usan la imagen de presentación genérica hasta ampliar la gestión visual del catálogo.

## Recorrido operativo

1. Crear producto y variantes; publicar precios en Precios.
2. Crear tela y definir consumo por variante.
3. Crear confección con unidades y materiales calculados desde la ficha de consumo.
4. Registrar proveedores, cotizaciones, compra y recepción. Recibir genera un rollo con coste y metros.
5. Confirmar material disponible; registrar corte neto, merma y retazo. El retazo se guarda como un rollo reutilizable, la merma se contabiliza por separado.
6. Completar costura, estampado/acabado y control de calidad. Registrar la entrada de prendas al almacén una sola vez.
7. Registrar pedido desde tienda o caja. Confirmar venta descuenta stock de forma transaccional. Un pedido pendiente no reserva existencias.
8. Operador o dueño registra courier, destinatario y guía, y avanza las etapas de empaquetado, entrega al courier, tránsito, entrega al cliente y cierre. Cada paso conserva su historial.

Cada confección lleva eventos con fecha, actor y observaciones. Cancelar una confección conserva los consumos registrados; no devuelve automáticamente tela ya cortada al rollo. Las operaciones principales y los cambios de personal figuran en auditoría.

El escáner recibe códigos reales mediante USB HID POS, serial o modo teclado. La conexión se verifica únicamente en los modos que lo permiten. La entrada manual no simula una conexión. Los detalles, límites del hardware y etapas de envío están en [envios-y-escaner.md](envios-y-escaner.md).

## Aplicación de logística

La aplicación todavía no está conectada. Debe consumir este mismo FastAPI, incluido `/api/v1/auth/login`, `/auth/me` y `/auth/refresh`, y utilizar los permisos recibidos. Compartir PostgreSQL no conecta automáticamente las aplicaciones. No debe incorporar acceso directo a la base de datos.

## Verificación

`npm run build` comprueba compilación, tipos y lint del frontend. `pytest` ejecuta la suite del backend. Las pruebas de integración se habilitan con `LKM_INTEGRATION_DATABASE_URL`: crean un esquema temporal dentro de una transacción y lo revierten al finalizar, sin modificar las tablas públicas.

La revisión visual en navegador quedó pendiente por el permiso de acceso a localhost; el usuario autorizó continuar sin ella. Arrancar los servidores o compilar no sustituye esa revisión.
