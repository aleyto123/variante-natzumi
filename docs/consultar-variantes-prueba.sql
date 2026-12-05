-- Abrir en Query Tool de pgAdmin, dentro de mi_proyecto_db.
-- Solo consulta: no modifica los datos.
SELECT current_database() AS base_de_datos, current_user AS usuario;

SELECT v.id, p.name AS producto, v.sku AS codigo,
       v.size AS talla, v.color,
       COALESCE(i.quantity, 0) AS existencias,
       pp.price AS precio_pen
FROM public.product_variants v
JOIN public.products p ON p.id = v.product_id
LEFT JOIN public.inventory i ON i.variant_id = v.id
LEFT JOIN public.price_lists pl ON pl.code = 'MINORISTA'
LEFT JOIN public.product_prices pp
       ON pp.variant_id = v.id AND pp.price_list_id = pl.id
WHERE v.sku LIKE 'NM-PRUEBA-%'
ORDER BY v.sku;
