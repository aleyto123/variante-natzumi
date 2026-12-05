import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import express from "express";
import { rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { pool, record, transaction } from "./db.js";
import { HttpError, read, send, text } from "./http.js";

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || Buffer.byteLength(jwtSecret) < 32) throw new Error("Configura JWT_SECRET con al menos 32 bytes.");
const issuer = "natzumi-expo16";
const ttl = 15 * 60;
const refreshDays = 7;
const tokenInput = z.object({ refresh_token: text(2048) });
const passwordInput = z.string().min(8).max(72).refine((value) => !bcrypt.truncates(value));
const hash = (value) => createHash("sha256").update(value).digest("hex");
const denied = () => new HttpError(401, "Credenciales o sesión inválidas.");
const unknownUserHash = await bcrypt.hash(randomBytes(32).toString("hex"), 12);
export const normalize = (value) => value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

async function current(db, id) {
  const { rows: [user] } = await db.query(
    `SELECT u.id, u.username, u.email, u.full_name, u.avatar_id,
       coalesce(array_agg(DISTINCT r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles,
       coalesce(array_agg(DISTINCT p.code) FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     LEFT JOIN role_permissions rp ON rp.role_id = r.id
     LEFT JOIN permissions p ON p.id = rp.permission_id
     WHERE u.id = $1 AND u.is_active GROUP BY u.id`, [id],
  );
  if (!user) throw denied();
  user.can_access_warehouse = user.permissions.includes("inventory:read");
  return user;
}

async function issue(db, userId) {
  const access = jwt.sign({}, jwtSecret, { subject: String(userId), issuer, expiresIn: ttl, algorithm: "HS256" });
  const refresh = randomBytes(32).toString("base64url");
  await db.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + $3 * interval '1 day')`, [userId, hash(refresh), refreshDays],
  );
  return { access_token: access, refresh_token: refresh, token_type: "bearer", expires_in: ttl };
}

export async function authenticate(req, _res, next) {
  const token = req.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) throw denied();
  let userId;
  try {
    userId = Number(jwt.verify(token, jwtSecret, { issuer, algorithms: ["HS256"] }).sub);
  } catch {
    throw denied();
  }
  if (!Number.isSafeInteger(userId) || userId < 1 || userId > 2147483647) throw denied();
  req.user = await current(pool, userId);
  next();
}

export const allow = (permission) => (req, _res, next) => {
  if (!req.user.permissions.includes(permission)) throw new HttpError(403, "Tu perfil no tiene ese permiso.");
  next();
};

export const auth = express.Router();
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: "draft-8", legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: { error: { code: "RATE_LIMIT", message: "Demasiados intentos. Vuelve a intentar más tarde." } },
});

auth.post("/auth/login", loginLimit, async (req, res) => {
  const data = read(z.object({ email: text(255), password: z.string().min(1).max(72) }), req.body);
  const { rows: [user] } = await pool.query(
    `SELECT id, password_hash FROM users WHERE is_active AND (lower(email) = $1 OR lower(username) = $2)
     ORDER BY (lower(email) = $1) DESC LIMIT 1`, [data.email.toLowerCase(), normalize(data.email)],
  );
  if (bcrypt.truncates(data.password) || !await bcrypt.compare(data.password, user?.password_hash ?? unknownUserHash) || !user) {
    throw denied();
  }
  const tokens = await transaction(async (db) => {
    await db.query("UPDATE users SET last_login_at = now() WHERE id = $1", [user.id]);
    return issue(db, user.id);
  });
  send(res, tokens);
});

auth.post("/auth/refresh", async (req, res) => {
  const { refresh_token } = read(tokenInput, req.body);
  const tokens = await transaction(async (db) => {
    const { rows: [session] } = await db.query(
      `UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1
       AND revoked_at IS NULL AND expires_at > now() RETURNING user_id`, [hash(refresh_token)],
    );
    if (!session) throw denied();
    await current(db, session.user_id);
    return issue(db, session.user_id);
  });
  send(res, tokens);
});

auth.post("/auth/logout", async (req, res) => {
  const { refresh_token } = read(tokenInput, req.body);
  await pool.query("UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL", [hash(refresh_token)]);
  send(res, { logged_out: true });
});

auth.get("/auth/me", authenticate, (req, res) => send(res, req.user));

auth.post("/account/password", authenticate, async (req, res) => {
  const data = read(z.object({ current_password: z.string().min(1).max(72), password: passwordInput }), req.body);
  await transaction(async (db) => {
    const { rows: [user] } = await db.query("SELECT password_hash FROM users WHERE id = $1 FOR UPDATE", [req.user.id]);
    if (bcrypt.truncates(data.current_password) || !await bcrypt.compare(data.current_password, user.password_hash)) {
      throw new HttpError(403, "La contraseña actual no es correcta.");
    }
    await db.query("UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2",
      [await bcrypt.hash(data.password, 12), req.user.id]);
    await db.query("UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [req.user.id]);
    await record(db, req.user.id, "account.password", req.user.id);
  });
  send(res, { changed: true });
});

auth.post("/auth/register", loginLimit, async (req, res) => {
  const data = read(z.object({
    email: z.email().max(255), full_name: text(255), password: passwordInput,
    phone: text(40).optional(), address: text(300).optional(),
  }), req.body);
  const user = await transaction(async (db) => {
    const { rows: [user] } = await db.query(
      "INSERT INTO users (email, full_name, password_hash, is_active) VALUES ($1, $2, $3, true) RETURNING id",
      [data.email.toLowerCase(), data.full_name, await bcrypt.hash(data.password, 12)],
    );
    await db.query("INSERT INTO user_roles SELECT $1, id FROM roles WHERE code = 'CLIENTE'", [user.id]);
    if (data.phone && data.address) {
      await db.query("INSERT INTO shop_profiles (user_id,phone,address) VALUES ($1,$2,$3)", [user.id, data.phone, data.address]);
    }
    return current(db, user.id);
  });
  send(res, user, 201);
});
