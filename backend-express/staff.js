import bcrypt from "bcryptjs";
import express from "express";
import { z } from "zod";
import { allow, authenticate, normalize } from "./auth.js";
import { pool, record, transaction } from "./db.js";
import { HttpError, id, read, send, text } from "./http.js";

export const staff = express.Router();
const staffRole = z.enum(["VENDEDOR", "OPERADOR"]);
const create = z.object({
  username: text(100).transform(normalize).pipe(z.string().regex(/^[a-z0-9_.-]{3,100}$/)),
  email: z.email().max(255),
  full_name: text(255),
  role: staffRole,
  password: z.string().min(8).max(72).refine((value) => !bcrypt.truncates(value)),
});
const change = z.object({ role: staffRole.optional(), is_active: z.boolean().optional() }).strict()
  .refine((value) => Object.keys(value).length > 0);

staff.get("/staff", authenticate, allow("users:read"), async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT u.id,u.username,u.email,u.full_name,u.avatar_id,u.is_active,u.last_login_at,
      array_agg(r.code ORDER BY r.code) AS roles
    FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
    WHERE r.code IN ('DUENO','ADMIN','VENDEDOR','OPERADOR') GROUP BY u.id ORDER BY u.id`);
  send(res, rows);
});

staff.post("/staff", authenticate, allow("users:write"), async (req, res) => {
  const data = read(create, req.body);
  if (["dueno", "admin"].includes(data.username)) throw new HttpError(409, "El nombre de usuario está reservado.");
  const row = await transaction(async (db) => {
    const { rows: [user] } = await db.query(
      `INSERT INTO users (username,email,full_name,password_hash,is_active)
       VALUES ($1,$2,$3,$4,true) RETURNING id,username,email,full_name,is_active`,
      [data.username, data.email.toLowerCase(), data.full_name, await bcrypt.hash(data.password, 12)],
    );
    await db.query("INSERT INTO user_roles SELECT $1,id FROM roles WHERE code=$2", [user.id, data.role]);
    await record(db, req.user.id, "staff.create", user.id);
    return { ...user, roles: [data.role] };
  });
  send(res, row, 201);
});

staff.patch("/staff/:id", authenticate, allow("users:write"), async (req, res) => {
  const userId = read(id, req.params.id);
  const data = read(change, req.body);
  await transaction(async (db) => {
    const target = await db.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [userId]);
    if (!target.rowCount) throw new HttpError(404, "La cuenta no existe.");
    const { rows } = await db.query(
      "SELECT code FROM roles r JOIN user_roles ur ON ur.role_id=r.id WHERE ur.user_id=$1", [userId]);
    if (userId === req.user.id || !rows.length || rows.some(({ code }) => !staffRole.safeParse(code).success)) {
      throw new HttpError(403, "Esta operación solo administra vendedores y operadores.");
    }
    if (data.role) {
      await db.query("DELETE FROM user_roles WHERE user_id=$1", [userId]);
      await db.query("INSERT INTO user_roles SELECT $1,id FROM roles WHERE code=$2", [userId, data.role]);
    }
    if (data.is_active !== undefined) {
      await db.query("UPDATE users SET is_active=$1,updated_at=now() WHERE id=$2", [data.is_active, userId]);
      if (!data.is_active) await db.query(
        "UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL", [userId]);
    }
    await record(db, req.user.id, "staff.update", userId);
  });
  send(res, { updated: true });
});

staff.get("/audit", authenticate, allow("audit:read"), async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT a.*, u.full_name AS actor_name FROM audit_events a
    LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 100`);
  send(res, rows);
});
