# DER de Natzumi & Mathias

[Código Mermaid completo](der-natzumi-mathias.mmd) · [Diagrama vectorial](der-natzumi-mathias.svg)

Este DER documenta la base del proyecto original; no representa el esquema actual de Express.
Se conserva como referencia para inspeccionar y migrar el respaldo de PostgreSQL.

Actualizado el 10 de noviembre de 2026 a partir de las tablas y restricciones reales de
`mi_proyecto_db.public`, con la migración `f81d06a231e4` aplicada.
Contiene **33 tablas de aplicación, 224 columnas y 49 claves foráneas**.
La tabla técnica `alembic_version` registra la versión del esquema.

## Abrir en Mermaid

1. Abre `der-natzumi-mathias.mmd` y copia todo su contenido, desde el primer `---`.
2. Pégalo en **Code** de Mermaid Live Editor.
3. Deja **Config** en `{}`. El archivo incluye la configuración completa.
4. Espera al renderizado y ajusta el zoom.

El diagrama usa esquinas curvas y tablas ajustadas al tamaño de sus campos.
La cuadrícula tiene cinco columnas y siete filas, con dos espacios libres al final.
Los recorridos usan conexiones nativas de Mermaid y esquinas ortogonales en los pasillos.
Se verificó con Mermaid 12.2.0.

## Ubicar las tablas

| Color | Parte del negocio | Tablas |
| --- | --- | --- |
| Violeta | Cuentas, acceso y auditoría | users, roles, permissions, user_roles, role_permissions, refresh_tokens, audit_events |
| Menta | Productos, fotos y stock | categories, products, product_variants, product_images, inventory, inventory_movements |
| Cian | Clientes, pedidos, ventas y precios | customers, orders, order_items, sales, price_lists, product_prices, price_history |
| Rosa | Telas, proveedores, compras y confección | fabrics, fabric_rolls, fabric_consumption, production_orders, production_order_materials, production_events, suppliers, fabric_quotes, fabric_cuts |
| Ámbar | Libro de reclamaciones | complaint_books, complaints, complaint_events, complaint_notifications |

## Leer las relaciones

Cada conexión lleva el nombre de la FK presente en la tabla hija.
Por ejemplo, `product_variants.product_id` conecta cada talla y color con `products.id`.
La relación del libro de reclamaciones usa `complaints.book_code` y
`complaint_books.code`.

- **PK** identifica la clave primaria.
- **FK** identifica una clave foránea.
- **UK** identifica una restricción de unicidad individual.
- **NULL** indica que el campo acepta valores nulos.
- `||` significa exactamente uno, `o|` significa cero o uno y `o{` significa cero o muchos.
- La línea continua indica que la FK forma parte de la clave primaria de la hija.
- La línea discontinua indica una relación cuya FK está fuera de esa clave primaria.

Las cardinalidades reflejan la nulabilidad y unicidad de PostgreSQL. Las claves primarias
compuestas se señalan con PK en cada columna que las integra. Las restricciones únicas
compuestas siguen vigentes en la base de datos.

Los datos de entrega se conservan en `orders`, incluidos `delivery_name`,
`delivery_phone` y `delivery_address`. El esquema actual ya tiene aplicada la
migración que retira `shipments` y `shipment_events`.

La generación y revisión contrastaron las 33 entidades y las 49 conexiones con el esquema.
Se comprobó que los campos caben en sus recuadros y que las líneas evitan el interior
de otras tablas. Los estilos CSS de posiciones y recorridos dependen de los nombres,
el orden y las medidas de este diagrama. Al cambiar el esquema, hay que recalcularlos.
