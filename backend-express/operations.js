import express from "express";
import { z } from "zod";
import { allow, authenticate } from "./auth.js";
import { demo, pool, record, transaction } from "./db.js";
import { HttpError, id, read, send } from "./http.js";

export const operations = express.Router();
operations.get("/expo/inventory", authenticate, allow("inventory:read"), async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT v.id,v.size,v.color,p.name,p.sku,coalesce(i.quantity,0) AS stock
    FROM product_variants v JOIN products p ON p.id=v.product_id
    LEFT JOIN inventory i ON i.variant_id=v.id
    WHERE p.is_active AND v.is_active ORDER BY p.name,v.size,v.color LIMIT 2000`);
  send(res, rows);
});

const quantity = z.number().int().min(0).max(1000000);
operations.patch("/expo/inventory/:id", authenticate, allow("inventory:write"), async (req, res) => {
  const variantId = read(id, req.params.id);
  const { stock, expected } = read(z.object({ stock: quantity, expected: quantity }), req.body);
  await transaction(async (db) => {
    const result = await db.query(`
      INSERT INTO inventory (variant_id,quantity)
      SELECT $1,$2 WHERE EXISTS (SELECT 1 FROM product_variants WHERE id=$1 AND is_active)
        AND ($3=0 OR EXISTS (SELECT 1 FROM inventory WHERE variant_id=$1))
      ON CONFLICT (variant_id) DO UPDATE SET quantity=excluded.quantity,updated_at=now()
      WHERE inventory.quantity=$3 RETURNING quantity`, [variantId, stock, expected]);
    if (!result.rowCount) throw new HttpError(409, "Las existencias cambiaron. Recarga antes de volver a guardar.");
    await record(db, req.user.id, "inventory.adjustment", variantId);
  });
  send(res, { id: variantId, stock });
});

operations.get("/expo/orders", authenticate, allow("orders:read"), async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT o.id,o.code,o.total,o.status,o.created_at,u.full_name,
      (SELECT coalesce(sum(quantity),0)::integer FROM shop_order_items WHERE order_id=o.id) AS units
    FROM shop_orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC LIMIT 200`);
  const { rows: [source] } = await pool.query("SELECT to_regclass('public.sales') IS NOT NULL AS restored");
  let history = demo.ventas.map((sale) => ({ ...sale, simulada: true }));
  if (source.restored) {
    const { rows: legacy } = await pool.query(`
      SELECT o.code AS codigo,s.total::text AS total,
        to_char(s.created_at AT TIME ZONE 'America/Lima','YYYY-MM-DD') AS fecha,
        (SELECT sum(quantity)::integer FROM order_items WHERE order_id=o.id) AS unidades,
        coalesce(o.notes LIKE '[DEMO OWNER DASHBOARD V1]%',false) AS simulada
      FROM sales s JOIN orders o ON o.id=s.order_id ORDER BY s.created_at DESC,s.id DESC LIMIT 200`);
    history = legacy;
  }
  send(res, { orders: rows, history });
});

operations.patch("/expo/orders/:id", authenticate, allow("orders:write"), async (req, res) => {
  const orderId = read(id, req.params.id);
  const { status } = read(z.object({ status: z.enum(["CONFIRMED", "COMPLETED"]) }), req.body);
  const expected = status === "CONFIRMED" ? "DRAFT" : "CONFIRMED";
  const order = await transaction(async (db) => {
    const { rows: [row] } = await db.query(
      "UPDATE shop_orders SET status=$1 WHERE id=$2 AND status=$3 RETURNING id,status", [status, orderId, expected],
    );
    if (!row) throw new HttpError(409, "Actualiza la lista antes de continuar con este pedido.");
    await record(db, req.user.id, "shop.order.status", orderId);
    return row;
  });
  send(res, order);
});
