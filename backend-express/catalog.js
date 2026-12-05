import express from "express";
import { z } from "zod";
import { allow, authenticate } from "./auth.js";
import { addVariant, pool, record, transaction } from "./db.js";
import { HttpError, id, paginate, read, send, text } from "./http.js";
import { deleteImage, receiveImage, uploadImage, validateImage } from "./media.js";

export const catalog = express.Router();
const write = [authenticate, allow("catalog:write")];
const variant = z.object({
  size: text(30), color: text(40), sku: text(64).optional(), is_active: z.boolean().optional(),
  price: z.number().nonnegative().max(99999999.99).multipleOf(0.01).optional(),
  stock: z.number().int().nonnegative().max(1000000).optional(),
});
const product = z.object({
  sku: text(64).regex(/^[A-Za-z0-9-]+$/),
  name: text(200),
  description: z.string().trim().max(4000).nullable().optional(),
  category_id: id.nullable().optional(),
  is_active: z.boolean().optional(),
});
const category = z.object({
  name: text(120), slug: text(140), parent_id: id.nullable().optional(), is_active: z.boolean().optional(),
});

function found(row) {
  if (!row) throw new HttpError(404, "El registro no existe.");
  return row;
}

async function patch(db, table, entryId, data, touched = false) {
  const fields = Object.keys(data);
  if (!fields.length) {
    return found((await db.query(`SELECT * FROM ${table} WHERE id = $1`, [entryId])).rows[0]);
  }
  const assignments = fields.map((field, index) => `${field} = $${index + 2}`);
  if (touched) assignments.push("updated_at = now()");
  const { rows: [row] } = await db.query(
    `UPDATE ${table} SET ${assignments.join(", ")} WHERE id = $1 RETURNING *`, [entryId, ...Object.values(data)],
  );
  return found(row);
}

async function inventoryAndPrice(db, variantId, price, stock) {
  if (price !== undefined) {
    await db.query(
      `INSERT INTO product_prices (variant_id, price_list_id, price)
       SELECT $1, id, $2 FROM price_lists WHERE code = 'MINORISTA'
       ON CONFLICT (variant_id, price_list_id) DO UPDATE SET price = excluded.price, updated_at = now()`,
      [variantId, price],
    );
  }
  if (stock !== undefined) {
    await db.query(
      `INSERT INTO inventory (variant_id, quantity) VALUES ($1,$2)
       ON CONFLICT (variant_id) DO UPDATE SET quantity = excluded.quantity, updated_at = now()`,
      [variantId, stock],
    );
  }
}

const variantRows = `SELECT v.*, coalesce(i.quantity,0) AS stock, pp.price
  FROM product_variants v LEFT JOIN inventory i ON i.variant_id = v.id
  LEFT JOIN price_lists pl ON pl.code = 'MINORISTA'
  LEFT JOIN product_prices pp ON pp.variant_id = v.id AND pp.price_list_id = pl.id`;
const imageRows = `SELECT id,product_id,variant_id,position,
  CASE WHEN url LIKE 'products/%' THEN '/api/v1/media/' || url ELSE url END AS url FROM product_images`;

catalog.get("/reports/search", ...write, async (req, res) => {
  const term = read(text(100), req.query.q);
  const { rows } = await pool.query(
    `SELECT 'Producto' AS type,id,name AS label,sku AS detail,'/admin/productos/' || id AS href
     FROM products WHERE position(lower($1) IN lower(name || ' ' || sku)) > 0 ORDER BY name LIMIT 8`, [term],
  );
  send(res, rows);
});

catalog.get("/products", async (req, res) => {
  const { rows, meta } = await paginate(pool, `SELECT p.*, coalesce(
    (SELECT json_agg(img ORDER BY img.position, img.id) FROM (${imageRows}) img WHERE img.product_id=p.id),
    '[]'::json) AS images FROM products p`, "p.id DESC", req.query);
  send(res, rows, 200, meta);
});

catalog.get("/products/:id", async (req, res) => {
  const entryId = read(id, req.params.id);
  const [productResult, variants, images] = await Promise.all([
    pool.query("SELECT * FROM products WHERE id = $1", [entryId]),
    pool.query(variantRows + " WHERE v.product_id = $1 ORDER BY v.id", [entryId]),
    pool.query(imageRows + " WHERE product_id = $1 ORDER BY position, id", [entryId]),
  ]);
  send(res, { ...found(productResult.rows[0]), variants: variants.rows, images: images.rows });
});

catalog.post("/products", ...write, async (req, res) => {
  const data = read(product.extend({ initial_variant: variant.optional() }), req.body);
  const row = await transaction(async (db) => {
    const { rows: [saved] } = await db.query(
      `INSERT INTO products (sku,name,description,category_id,is_active)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [data.sku, data.name, data.description, data.category_id, data.is_active ?? true],
    );
    if (data.initial_variant) {
      const created = await addVariant(db, saved.id, data.initial_variant, data.initial_variant.price);
      await inventoryAndPrice(db, created.id, undefined, data.initial_variant.stock);
    }
    await record(db, req.user.id, "catalog.product.create", saved.id);
    return saved;
  });
  send(res, row, 201);
});

catalog.patch("/products/:id", ...write, async (req, res) => {
  const entryId = read(id, req.params.id);
  const data = read(product.partial(), req.body);
  send(res, await transaction(async (db) => {
    const row = await patch(db, "products", entryId, data, true);
    await record(db, req.user.id, "catalog.product.update", entryId);
    return row;
  }));
});

catalog.delete("/products/:id", ...write, async (req, res) => {
  const entryId = read(id, req.params.id);
  const row = await transaction(async (db) => {
    found((await db.query("SELECT id FROM products WHERE id=$1 FOR UPDATE", [entryId])).rows[0]);
    const { rowCount } = await db.query(
      "SELECT 1 FROM product_images WHERE product_id=$1 AND cloudinary_public_id IS NOT NULL LIMIT 1",
      [entryId],
    );
    if (rowCount) throw new HttpError(409, "Elimina primero las fotografías alojadas en Cloudinary.");
    const deleted = found((await db.query("DELETE FROM products WHERE id = $1 RETURNING id,name", [entryId])).rows[0]);
    await record(db, req.user.id, "catalog.product.delete", entryId);
    return deleted;
  });
  send(res, { ...row, deleted: true });
});

catalog.post("/products/:id/images/upload", ...write, receiveImage, async (req, res) => {
  const productId = read(id, req.params.id);
  if (!req.file) throw new HttpError(422, "Selecciona una imagen para subir.");
  const format = validateImage(req.file);
  const variantId = req.body.variant_id ? read(id, req.body.variant_id) : null;
  let uploaded;
  try {
    const image = await transaction(async (db) => {
      found((await db.query("SELECT id FROM products WHERE id=$1 FOR UPDATE", [productId])).rows[0]);
      if (variantId !== null) {
        found((await db.query(
          "SELECT id FROM product_variants WHERE id=$1 AND product_id=$2 FOR KEY SHARE",
          [variantId, productId],
        )).rows[0]);
      }
      uploaded = await uploadImage(req.file.buffer, format);
      const { rows: [saved] } = await db.query(
        `INSERT INTO product_images (product_id,variant_id,url,position,cloudinary_public_id)
         SELECT $1,$2,$3,coalesce(max(position),-1)+1,$4
         FROM product_images WHERE product_id=$1 RETURNING id,product_id,variant_id,position,url`,
        [productId, variantId, uploaded.url, uploaded.publicId],
      );
      await record(db, req.user.id, "catalog.image.upload", saved.id);
      return saved;
    });
    send(res, image, 201);
  } catch (error) {
    if (uploaded) {
      try {
        await deleteImage(uploaded.publicId);
      } catch (cleanupError) {
        console.error("Cloudinary upload cleanup failed:", cleanupError.status ?? cleanupError.name);
      }
    }
    throw error;
  }
});

catalog.delete("/products/:id/images/:imageId", ...write, async (req, res) => {
  const productId = read(id, req.params.id);
  const imageId = read(id, req.params.imageId);
  const result = await transaction(async (db) => {
    const image = found((await db.query(
      "SELECT id,cloudinary_public_id FROM product_images WHERE id=$1 AND product_id=$2 FOR UPDATE",
      [imageId, productId],
    )).rows[0]);
    if (image.cloudinary_public_id) await deleteImage(image.cloudinary_public_id);
    await db.query("DELETE FROM product_images WHERE id=$1", [imageId]);
    await record(db, req.user.id, "catalog.image.delete", imageId);
    return { id: imageId, deleted: true };
  });
  send(res, result);
});

catalog.post("/products/:id/variants", ...write, async (req, res) => {
  const entryId = read(id, req.params.id);
  const data = read(variant, req.body);
  const row = await transaction(async (db) => {
    const created = await addVariant(db, entryId, data, data.price);
    await inventoryAndPrice(db, created.id, undefined, data.stock);
    await record(db, req.user.id, "catalog.variant.create", created.id);
    return created;
  });
  send(res, { ...row, stock: data.stock ?? 0, price: data.price ?? null }, 201);
});

catalog.patch("/variants/:id", ...write, async (req, res) => {
  const entryId = read(id, req.params.id);
  const { price, stock, ...data } = read(variant.partial(), req.body);
  const row = await transaction(async (db) => {
    await patch(db, "product_variants", entryId, data);
    await inventoryAndPrice(db, entryId, price, stock);
    await record(db, req.user.id, "catalog.variant.update", entryId);
    return (await db.query(variantRows + " WHERE v.id = $1", [entryId])).rows[0];
  });
  send(res, row);
});

catalog.get("/categories", async (req, res) => {
  const { rows, meta } = await paginate(pool, `SELECT c.*,
    (SELECT count(*)::integer FROM products p WHERE p.category_id = c.id) AS product_count
    FROM categories c`, "c.name", req.query);
  send(res, rows, 200, meta);
});

catalog.post("/categories", ...write, async (req, res) => {
  const data = read(category, req.body);
  const row = await transaction(async (db) => {
    const { rows: [saved] } = await db.query(
      "INSERT INTO categories (name,slug,parent_id,is_active) VALUES ($1,$2,$3,$4) RETURNING *",
      [data.name, data.slug, data.parent_id, data.is_active ?? true],
    );
    await record(db, req.user.id, "catalog.category.create", saved.id);
    return saved;
  });
  send(res, row, 201);
});

catalog.patch("/categories/:id", ...write, async (req, res) => {
  const entryId = read(id, req.params.id);
  const data = read(category.partial(), req.body);
  if (data.parent_id === entryId) throw new HttpError(422, "Una categoría no puede ser su propia categoría superior.");
  send(res, await transaction(async (db) => {
    const row = await patch(db, "categories", entryId, data);
    await record(db, req.user.id, "catalog.category.update", entryId);
    return row;
  }));
});

catalog.get("/shop/catalog", async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT lower(p.sku) AS id, p.id AS product_id, p.name, p.description,
      coalesce(c.name,'Prendas') AS category,
      CASE WHEN c.slug LIKE 'boys-%' THEN 'boys' ELSE 'girls' END AS collection,
      (SELECT url FROM (${imageRows}) img WHERE product_id = p.id ORDER BY position, id LIMIT 1) AS image_url,
      (array_agg(pp.price ORDER BY v.id))[1] AS price,
      json_agg(json_build_object('id',v.id,'sku',v.sku,'size',v.size,'color',v.color,
        'price',pp.price::text,'stock',coalesce(i.quantity,0)) ORDER BY v.id) AS variants
    FROM products p LEFT JOIN categories c ON c.id = p.category_id
    JOIN product_variants v ON v.product_id = p.id AND v.is_active
    JOIN price_lists pl ON pl.code = 'MINORISTA' AND pl.is_active
    JOIN product_prices pp ON pp.variant_id = v.id AND pp.price_list_id = pl.id
    LEFT JOIN inventory i ON i.variant_id = v.id
    WHERE p.is_active GROUP BY p.id,c.name,c.slug ORDER BY p.id`);
  res.set("Cache-Control", "no-store");
  send(res, rows);
});
