import { randomUUID } from "node:crypto";
import express from "express";
import { z } from "zod";
import { authenticate } from "./auth.js";
import { pool, record, transaction } from "./db.js";
import { HttpError, read, send, text } from "./http.js";

export const shop = express.Router();
const profile = z.object({ full_name: text(150), phone: text(40).min(7), address: text(300) });
const checkout = z.object({
  request_id: z.uuid(),
  items: z.array(z.object({
    product_code: text(64), size: text(30), color: text(40), quantity: z.number().int().min(1).max(99),
  })).min(1).max(30),
});

shop.get("/account/profile", authenticate, async (req, res) => {
  const { rows: [details] } = await pool.query("SELECT phone,address FROM shop_profiles WHERE user_id=$1", [req.user.id]);
  send(res, { ...req.user, phone: details?.phone ?? null, address: details?.address ?? null });
});

shop.patch("/account/profile", authenticate, async (req, res) => {
  const data = read(profile, req.body);
  await transaction(async (db) => {
    await db.query("UPDATE users SET full_name=$1,updated_at=now() WHERE id=$2", [data.full_name, req.user.id]);
    await db.query(
      `INSERT INTO shop_profiles (user_id,phone,address) VALUES ($1,$2,$3)
       ON CONFLICT (user_id) DO UPDATE SET phone=excluded.phone,address=excluded.address`,
      [req.user.id, data.phone, data.address],
    );
  });
  send(res, data);
});

shop.patch("/account/avatar", authenticate, async (req, res) => {
  const { avatar_id } = read(z.object({ avatar_id: z.number().int().min(1).max(10) }), req.body);
  await pool.query("UPDATE users SET avatar_id=$1,updated_at=now() WHERE id=$2", [avatar_id, req.user.id]);
  send(res, { avatar_id });
});

shop.get("/account/orders", authenticate, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT o.id,o.code,o.total,o.status,o.delivery_address,o.created_at,
       coalesce((SELECT json_agg(json_build_object('name',i.name,'size',i.size,'color',i.color,
          'quantity',i.quantity,'unit_price',i.unit_price::text) ORDER BY i.id)
          FROM shop_order_items i WHERE i.order_id=o.id),'[]'::json) AS items
     FROM shop_orders o WHERE o.user_id=$1 ORDER BY o.id DESC`, [req.user.id],
  );
  send(res, rows);
});

shop.post("/shop/checkout", authenticate, async (req, res) => {
  const { request_id, items } = read(checkout, req.body);
  const receipt = await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock($1,160017)", [req.user.id]);
    const { rows: [existing] } = await db.query(
      "SELECT code,total FROM shop_orders WHERE user_id=$1 AND request_id=$2", [req.user.id, request_id],
    );
    if (existing) return existing;
    const { rows: [details] } = await db.query("SELECT address FROM shop_profiles WHERE user_id=$1", [req.user.id]);
    if (!details) throw new HttpError(422, "Completa tu dirección de entrega en Mi cuenta antes de registrar el pedido.");

    const lines = new Map();
    for (const item of items) {
      const { rows: [entry] } = await db.query(
        `SELECT v.id,v.size,v.color,p.name,pp.price
         FROM product_variants v JOIN products p ON p.id=v.product_id
         JOIN product_prices pp ON pp.variant_id=v.id
         JOIN price_lists pl ON pl.id=pp.price_list_id AND pl.code='MINORISTA' AND pl.is_active
         WHERE lower(p.sku)=lower($1) AND v.size=$2 AND lower(v.color)=lower($3)
           AND v.is_active AND p.is_active ORDER BY v.id LIMIT 1`,
        [item.product_code, item.size, item.color],
      );
      if (!entry) throw new HttpError(409, "Una de las prendas ya no está disponible.");
      if (lines.has(entry.id)) throw new HttpError(422, "Hay prendas repetidas en el pedido.");
      lines.set(entry.id, { ...entry, quantity: item.quantity });
    }
    let amount = 0n;
    for (const line of [...lines.values()].sort((a, b) => a.id - b.id)) {
      const updated = await db.query(
        `UPDATE inventory SET quantity=quantity-$2,updated_at=now()
         WHERE variant_id=$1 AND quantity >= $2`, [line.id, line.quantity],
      );
      if (!updated.rowCount) throw new HttpError(409, "Una de las prendas no tiene existencias suficientes.");
      amount += BigInt(line.price.replace(".", "")) * BigInt(line.quantity);
    }
    const total = `${amount / 100n}.${String(amount % 100n).padStart(2, "0")}`;
    const { rows: [order] } = await db.query(
      `INSERT INTO shop_orders (user_id,request_id,code,total,delivery_address)
       VALUES ($1,$2,$3,$4,$5) RETURNING id,code,total`,
      [req.user.id, request_id, `EXP-${randomUUID().toUpperCase()}`, total, details.address],
    );
    for (const line of lines.values()) {
      await db.query(
        `INSERT INTO shop_order_items (order_id,variant_id,name,size,color,quantity,unit_price)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [order.id, line.id, line.name, line.size, line.color, line.quantity, line.price],
      );
    }
    await record(db, req.user.id, "shop.order.create", order.id);
    return { code: order.code, total: order.total };
  });
  send(res, receipt, 201);
});
