import express from "express";
import { fileURLToPath } from "node:url";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { z } from "zod";
import { auth, normalize } from "./auth.js";
import { catalog } from "./catalog.js";
import { initialize, pool } from "./db.js";
import { HttpError, read, send, sendError, text } from "./http.js";
import { shop } from "./shop.js";
import { staff } from "./staff.js";
import { operations } from "./operations.js";

const app = express();
app.use(helmet());
app.use(express.json({ limit: "64kb" }));
app.disable("x-powered-by");
app.use("/api/v1/media", express.static(fileURLToPath(new URL("./public-media/", import.meta.url)), {
  dotfiles: "ignore", index: false, redirect: false, maxAge: "1d",
}));
app.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  send(res, { status: "ok" });
});
app.use("/api/v1/auth", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api/v1/account", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api/v1", auth, catalog, shop, staff, operations);
app.get("/api/v1/health", async (_req, res) => {
  await pool.query("SELECT 1");
  send(res, { status: "ok" });
});

const assistantLimit = rateLimit({
  windowMs: 60_000, limit: 12, standardHeaders: "draft-8", legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: { error: { code: "RATE_LIMIT", message: "Nami recibió muchas consultas. Intenta de nuevo en un momento." } },
});
const messageList = z.object({ messages: z.array(z.object({
  role: z.enum(["user", "assistant"]), content: text(600),
})).min(1).max(5) });

app.post("/api/v1/assistant/chat", assistantLimit, async (req, res) => {
  const { messages } = read(messageList, req.body);
  const last = messages.at(-1);
  if (last.role !== "user") throw new HttpError(422, "Escribe una pregunta para Nami.");
  const question = normalize(last.content);
  if (/\b(envio|envios|delivery|recojo|provincias)\b/.test(question)) {
    return send(res, { reply: "El plazo referencial es de 24 a 48 horas en Lima y de 2 a 5 días hábiles a provincias.", links: [{ label: "Ver envíos", href: "/envios" }], products: [] });
  }
  const key = process.env.DEEPSEEK_API_KEY?.trim();
  if (!key) throw new HttpError(503, "Nami está disponible para consultas de envíos. Para otras preguntas, escríbenos por WhatsApp.");
  try {
    const response = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "deepseek-flash",
        thinking: { type: "disabled" },
        max_tokens: 220,
        messages: [{
          role: "system",
          content: "Eres Nami, asistente de Natzumi y Mathias, tienda de ropa infantil. Responde brevemente en español. No inventes información sobre stock, pedidos o precios y no solicites datos personales.",
        }, ...messages],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error();
    const reply = (await response.json()).choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error();
    return send(res, { reply, links: [], products: [] });
  } catch {
    throw new HttpError(502, "Nami no pudo responder. Intenta de nuevo en un momento.");
  }
});

app.use((_req, _res, next) => next(new HttpError(404, "Ruta no disponible.")));
app.use((error, _req, res, _next) => {
  if (error instanceof HttpError) return sendError(res, error.status, `HTTP_${error.status}`, error.message);
  if (error.code === "23505") return sendError(res, 409, "DUPLICATE", "Ya existe un registro con esos datos.");
  if (error.code === "23503") return sendError(res, 409, "RELATIONSHIP_CONFLICT", "Hay relaciones que impiden guardar o eliminar el registro.");
  if (error.status === 400 || error.status === 413) return sendError(res, error.status, "INVALID_BODY", "La solicitud no es válida.");
  console.error("Error de la API:", error.code ?? error.name);
  return sendError(res, 500, "INTERNAL_ERROR", "El servidor no pudo completar la operación.");
});

await initialize();
const server = app.listen(Number(process.env.PORT ?? 8000), "0.0.0.0", () => console.log("API Express lista."));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => pool.end()));
}
