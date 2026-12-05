import { z } from "zod";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const id = z.coerce.number().int().positive().max(2147483647);
export const text = (max) => z.string().trim().min(1).max(max);
const paging = z.object({
  page: id.default(1),
  page_size: id.max(100).default(20),
});

export function read(schema, data) {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new HttpError(422, "Revisa los datos enviados.");
  return parsed.data;
}

export function send(res, data, status = 200, meta = {}) {
  return res.status(status).json({ data, meta });
}

export function sendError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

export async function paginate(db, baseQuery, order, query, params = []) {
  const { page, page_size } = read(paging, query);
  const { rows: [total] } = await db.query(`SELECT count(*)::integer AS value FROM (${baseQuery}) q`, params);
  const { rows } = await db.query(
    `${baseQuery} ORDER BY ${order} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, page_size, (page - 1) * page_size],
  );
  return { rows, meta: { page, page_size, total_items: total.value, total_pages: Math.ceil(total.value / page_size) } };
}
