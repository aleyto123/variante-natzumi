import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import bcrypt from "bcryptjs";
import pg from "pg";

export const demo = JSON.parse(await readFile(new URL("./demo-data.json", import.meta.url), "utf8"));
if (!process.env.DATABASE_URL) throw new Error("Configura DATABASE_URL.");
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
pool.on("error", () => console.error("PostgreSQL: se perdió una conexión inactiva."));

export async function transaction(operation) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export function record(client, user, action, target) {
  return client.query("INSERT INTO audit_events (actor_id, action, target, detail) VALUES ($1, $2, $3, '')",
    [user, action, String(target)]);
}

export async function addVariant(client, productId, variant, price) {
  const code = randomUUID();
  const { rows: [row] } = await client.query(
    `INSERT INTO product_variants (product_id, sku, size, color, barcode, is_active)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [productId, variant.sku ?? code, variant.size, variant.color, code, variant.is_active ?? true],
  );
  if (price !== undefined) {
    await client.query(
      `INSERT INTO product_prices (variant_id, price_list_id, price)
       SELECT $1, id, $2 FROM price_lists WHERE code = 'MINORISTA'`, [row.id, price],
    );
  }
  return row;
}

async function seedOwner(client) {
  const { rowCount } = await client.query("SELECT 1 FROM users WHERE username = 'dueno'");
  if (rowCount) return;
  const password = process.env.OWNER_PASSWORD ?? "";
  if (password.length < 12 || bcrypt.truncates(password)) {
    throw new Error("Para crear el dueño, configura OWNER_PASSWORD con al menos 12 caracteres y hasta 72 bytes.");
  }
  await client.query(
    `WITH owner AS (
       INSERT INTO users (username, email, full_name, password_hash, is_active)
       VALUES ('dueno', 'dueno@example.invalid', 'Dueño', $1, true) RETURNING id
     )
     INSERT INTO user_roles SELECT owner.id, roles.id FROM owner, roles WHERE code = 'DUENO'`,
    [await bcrypt.hash(password, 12)],
  );
}

async function seedWorkers(client) {
  const workers = [
    { username: "vendedor", name: "Vendedor de demostración", role: "VENDEDOR", password: process.env.SELLER_PASSWORD },
    { username: "operador", name: "Operador de demostración", role: "OPERADOR", password: process.env.OPERATOR_PASSWORD },
  ];
  for (const { username, name, role, password } of workers) {
    if (!password) continue;
    const existing = await client.query("SELECT 1 FROM users WHERE username=$1", [username]);
    if (existing.rowCount) continue;
    if (password.length < 12 || bcrypt.truncates(password)) throw new Error("Usa entre 12 caracteres y 72 bytes para las cuentas de demostración.");
    await client.query(
      `WITH worker AS (
         INSERT INTO users (username,email,full_name,password_hash,is_active)
         VALUES ($1,$2,$3,$4,true) RETURNING id
       )
       INSERT INTO user_roles SELECT worker.id,roles.id FROM worker,roles WHERE roles.code=$5`,
      [username, `${username}@example.invalid`, name, await bcrypt.hash(password, 12), role],
    );
  }
}

async function seedCatalog(client) {
  const { rowCount } = await client.query("SELECT 1 FROM products LIMIT 1");
  if (rowCount) return;
  const reference = new URL("./reference-products.json", import.meta.url);
  const products = JSON.parse(await readFile(reference, "utf8"));
  const stockByVariant = new Map(demo.stock.map((item) => [
    [item.product_code, item.size, item.color.toLowerCase()].join("|"), item.quantity,
  ]));
  const imagesByProduct = new Map(demo.images.map((image) => [image.product_code, image.path]));
  for (const product of products) {
    const slug = `${product.collection}-${product.category.toLowerCase()}`;
    const name = `${product.category} · ${product.collection === "girls" ? "Niñas" : "Niños"}`;
    const { rows: [category] } = await client.query(
      `INSERT INTO categories (name, slug, is_active) VALUES ($1, $2, true)
       ON CONFLICT (slug) DO UPDATE SET slug = excluded.slug RETURNING id`, [name, slug],
    );
    const { rows: [entry] } = await client.query(
      "INSERT INTO products (sku, name, category_id, is_active) VALUES ($1, $2, $3, true) RETURNING id",
      [product.id, product.name, category.id],
    );
    const image = imagesByProduct.get(product.id.toLowerCase());
    if (image) await client.query(
      "INSERT INTO product_images (product_id,url,position) VALUES ($1,$2,0)", [entry.id, image],
    );
    for (const size of product.sizes) {
      for (const color of product.colors) {
        const variant = await addVariant(client, entry.id, { size: String(size), color }, product.price);
        const stockKey = [product.id.toLowerCase(), String(size), color.toLowerCase()].join("|");
        const quantity = stockByVariant.get(stockKey);
        if (quantity !== undefined) {
          await client.query("INSERT INTO inventory (variant_id,quantity) VALUES ($1,$2)", [variant.id, quantity]);
          stockByVariant.delete(stockKey);
        }
      }
    }
  }
  if (stockByVariant.size) throw new Error("El inventario de demostración no coincide con el catálogo de referencia.");
}

export async function initialize() {
  const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  await transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(160016)");
    await client.query(schema);
    await client.query(`
      INSERT INTO roles (code, name) VALUES
        ('DUENO','Dueño'), ('CLIENTE','Cliente'), ('VENDEDOR','Vendedor'), ('OPERADOR','Operador logístico')
      ON CONFLICT DO NOTHING;
      INSERT INTO permissions (code, description) VALUES
        ('catalog:write','Gestionar catálogo'), ('inventory:read','Consultar existencias'),
        ('inventory:write','Actualizar existencias'), ('orders:read','Consultar pedidos y ventas'),
        ('orders:write','Actualizar pedidos web'),
        ('users:read','Consultar trabajadores'), ('users:write','Administrar trabajadores'),
        ('audit:read','Consultar auditoría')
      ON CONFLICT DO NOTHING;
      INSERT INTO role_permissions
      SELECT roles.id, permissions.id FROM roles CROSS JOIN permissions
      WHERE (roles.code = 'DUENO' AND permissions.code IN
        ('catalog:write','inventory:read','inventory:write','orders:read','orders:write','users:read','users:write','audit:read'))
        OR (roles.code = 'VENDEDOR' AND permissions.code IN ('inventory:read','orders:read','orders:write'))
        OR (roles.code = 'OPERADOR' AND permissions.code IN ('inventory:read','inventory:write'))
      ON CONFLICT DO NOTHING;
      INSERT INTO price_lists (code, name, currency, is_active)
      VALUES ('MINORISTA','Venta minorista','PEN',true) ON CONFLICT DO NOTHING;
    `);
    await seedOwner(client);
    await seedWorkers(client);
    await seedCatalog(client);
  });
}
