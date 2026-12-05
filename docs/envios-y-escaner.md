# Envíos y escáner de operación

## Entregas

Los envíos se coordinan por WhatsApp. El pedido guarda el nombre, teléfono y dirección
de entrega mediante \`delivery_name\`, \`delivery_phone\` y \`delivery_address\`.

El panel permite confirmar, cancelar y cerrar pedidos. Al confirmar se registra la
venta y se descuenta stock. Al cerrar se conserva la venta y se marca el pedido como
completado. Cada cliente consulta sus compras en Mis pedidos.

La migración \`f81d06a231e4\` copia el contacto de entrega al pedido y retira las tablas
\`shipments\` y \`shipment_events\`, las columnas \`tracking\` y \`dispatch_status\`,
y el permiso \`orders:dispatch\`. Los endpoints de seguimiento y despacho se retiran.
El historial de migraciones anteriores se conserva para poder actualizar cualquier
instalación existente con \`alembic upgrade head\`.

## Lector físico

El panel ofrece tres modos. No contiene botones que simulen escaneos.

- **USB HID POS:** WebHID con conexión autorizada por el usuario en Chrome/Edge. La biblioteca contempla lectores Honeywell, Zebra y Datalogic compatibles con ese modo; la compatibilidad depende del modelo y su configuración.
- **USB serial:** Web Serial, con velocidad configurable según el manual del lector. Requiere un dispositivo que exponga un puerto serial, no un lector configurado solo como teclado.
- **Modo teclado:** cualquier lector que escriba el código y envíe Enter puede introducirlo en el campo de código. No permite verificar desde una web si el cable está conectado. Escribir o consultar un código no pone el indicador en verde.

El indicador inicia rojo y cambia a verde únicamente tras un evento real de conexión abierta. Desconectar o recibir una incompatibilidad vuelve a rojo. Verde indica transporte conectado; la fecha de última lectura permite distinguir conexión de una lectura efectiva. No se afirma que el sensor óptico funcione solo porque el cable esté conectado. El equipo todavía no dispone del escáner; las pruebas físicas quedan pendientes de su compra.

La conexión se comparte entre Escáner y Caja. En Caja, una lectura agrega una unidad de la variante cuyo SKU coincide exactamente; seleccionar una tarjeta es una operación manual distinta. Consultar un código en Escáner no altera inventario ni registra ventas.

Dependencias fijadas en versión 1.2.2: `@point-of-sale/webhid-barcode-scanner` y `@point-of-sale/webserial-barcode-scanner`, licencia MIT. Se cargan al conectar y requieren HTTPS o localhost. La aplicación móvil deberá usar su integración nativa de cámara/lector y consumir la misma API; no se modifica en esta entrega.

Fuentes técnicas:

- [WebHID y restricciones de dispositivos protegidos](https://developer.chrome.com/docs/capabilities/hid)
- [Biblioteca de lectores HID POS](https://github.com/at-point-of-sale/WebHidBarcodeScanner)
- [Biblioteca de lectores seriales](https://github.com/NielsLeenheer/WebSerialBarcodeScanner)

## Comprobación

La suite de PostgreSQL utiliza un esquema temporal reversible y comprueba los permisos, el contacto de entrega, las compras propias, el cierre de pedidos y la ausencia de dobles descuentos. Las comprobaciones del indicador usan transportes simulados: rojo inicial, verde tras conexión, lectura, desconexión y cancelación con eventos tardíos. Esto no sustituye una prueba con el lector físico.

La revisión visual en navegador permanece pendiente por el permiso de localhost; el usuario autorizó continuar sin ella.
