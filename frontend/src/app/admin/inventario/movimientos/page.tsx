"use client";

import { use, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { api, ApiClientError } from "@/lib/api";
import type { MovementRead } from "@/types";
import InventoryVariantLink from "@/components/admin/InventoryVariantLink";
import OwnerIcon from "@/components/admin/OwnerIcon";
import styles from "./Movements.module.css";

const PAGE_SIZE = 6;
const types = {
  IN: ["Ingreso", "↓"], OUT: ["Salida", "↑"], ADJUSTMENT: ["Ajuste", "⚙"],
  SALE: ["Venta", ""], PRODUCTION: ["Producción", ""], RETURN: ["Devolución", "↶"],
} as const;
const date = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Lima",
});
const number = new Intl.NumberFormat("es-PE");

type Summary = { today: number; incoming: number; outgoing: number; stock: number };
const metrics: [keyof Summary, string, string][] = [
  ["today", "Movimientos hoy", "box"],
  ["incoming", "Ingresos de hoy", "↓"],
  ["outgoing", "Salidas de hoy", "↑"],
  ["stock", "Stock total", "layers"],
];

export default function AdminMovimientosPage({ searchParams }: { searchParams: Promise<{ variante?: string }> }) {
  const selectedVariant = Number(use(searchParams).variante);
  const variantId = Number.isSafeInteger(selectedVariant) && selectedVariant > 0 ? selectedVariant : undefined;
  const [items, setItems] = useState<MovementRead[]>([]);
  const [filter, setFilter] = useState("");
  const [days, setDays] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<Summary>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE), dashboard: "true" });
    if (variantId) params.set("variant_id", String(variantId));
    if (filter) params.set("movement_type", filter);
    if (days) params.set("days", days);
    setLoading(true);
    setError("");
    api.get<MovementRead[]>(`/inventory/movements?${params}`, { signal: controller.signal })
      .then(({ data, meta }) => {
        if (controller.signal.aborted) return;
        setItems(data);
        setTotal(meta.total_items ?? 0);
        setSummary(meta.summary as Summary | undefined);
      })
      .catch(cause => {
        if (!controller.signal.aborted) setError(cause instanceof ApiClientError ? cause.message : "No se pudo cargar el historial.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, filter, days, variantId, retry]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const numbers = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter(value => value > 0 && value <= pages).sort((a, b) => a - b);

  return <div className={styles.page}>
    <header className={styles.hero}>
      <nav className={styles.breadcrumb} aria-label="Ruta de inventario">
        <Link href="/admin">Panel de Gestión</Link><span aria-hidden="true">›</span>
        <Link href="/admin/inventario">Inventario</Link><span aria-hidden="true">›</span>
        <strong aria-current="page">Movimientos</strong>
      </nav>
      <div className={styles.title}>
        <span><OwnerIcon name="chart" /></span>
        <div><h1>Movimientos de inventario</h1><p>Cantidad indica cuántas unidades entraron o salieron. Stock resultante indica cuántas quedaron después del movimiento.</p></div>
      </div>
      <section className={styles.metrics} aria-label="Resumen del almacén">
        {metrics.map(([key, label, icon]) => <article key={key} data-metric={key}>
          <span>{icon.length === 1 ? <span aria-hidden="true">{icon}</span> : <OwnerIcon name={icon} />}</span>
          <div><strong>{label}</strong><b>{summary ? number.format(summary[key]) : "—"}</b></div>
        </article>)}
      </section>
      <Image className={styles.heroPhoto} src="/products/floating/polera-osito.webp" alt="" width={220} height={220} />
    </header>

    {variantId && <p>Mostrando la variante seleccionada. <Link className={styles.link} href="/admin/inventario/movimientos" onClick={() => setPage(1)}>Ver todas las prendas</Link></p>}

    <div className={styles.toolbar}>
      <div className={styles.filters} role="group" aria-label="Tipo de movimiento">
        <strong>Tipo</strong>
        <button type="button" aria-pressed={!filter} onClick={() => { setFilter(""); setPage(1); }}><OwnerIcon name="layers" />Todos</button>
        {Object.entries(types).map(([key, [label, icon]]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => { setFilter(key); setPage(1); }}>
          {icon ? <span aria-hidden="true">{icon}</span> : <OwnerIcon name={key === "SALE" ? "cart" : "factory"} />}{label}
        </button>)}
      </div>
      <select aria-label="Fecha de movimiento" value={days} onChange={event => { setDays(event.target.value); setPage(1); }}>
        <option value="">Todas las fechas</option><option value="1">Hoy</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option>
      </select>
    </div>

    <section className={styles.card} aria-label="Historial de movimientos" aria-busy={loading}>
      {error && <p className={styles.error} role="alert">{error} <button onClick={() => setRetry(value => value + 1)}>Reintentar</button></p>}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead><tr><th>#</th><th>Tipo</th><th>Producto · talla y color</th><th>Cantidad</th><th>Stock resultante</th><th>Motivo / ref.</th><th>Fecha</th><th><span className="sr-only">Acciones</span></th></tr></thead>
          <tbody>
            {loading || error || !items.length ? <tr><td colSpan={8} className={styles.empty}>{loading ? "Cargando movimientos…" : error ? "No se pudo cargar el historial." : "No hay movimientos para estos filtros."}</td></tr> :
              items.map(item => <tr key={item.id}>
                <td><strong>{item.id}</strong></td>
                <td><span className={styles.pill} data-type={item.movement_type}>{item.movement_type === "SALE" && <OwnerIcon name="cart" />}{types[item.movement_type]?.[0] ?? item.movement_type}</span></td>
                <td><InventoryVariantLink variant={item.variant} variantId={item.variant_id} /></td>
                <td className={styles.numeric}><span className={styles.pill} data-sign={Math.sign(item.quantity)}>{item.quantity > 0 ? "+" : ""}{item.quantity}</span></td>
                <td className={styles.numeric}><span className={styles.stock}><OwnerIcon name="box" />{item.balance_after}</span></td>
                <td>{item.reason ?? ([item.reference_type, item.reference_id].filter(Boolean).join(" · ") || "—")}</td>
                <td><time dateTime={item.created_at}>{date.format(new Date(item.created_at))}</time></td>
                <td><Link className={styles.view} href={`/admin/inventario/variante/${item.variant_id}`} aria-label={`Ver variante del movimiento ${item.id}`}>Ver</Link></td>
              </tr>)
            }
          </tbody>
        </table>
      </div>
      <footer className={styles.pagination}>
        <span aria-live="polite">{!loading && !error && (items.length ? `Mostrando ${(page - 1) * PAGE_SIZE + 1}–${(page - 1) * PAGE_SIZE + items.length} de ${total} movimientos` : "0 movimientos")}</span>
        <nav aria-label="Páginas de movimientos">
          <button disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} aria-label="Página anterior">‹</button>
          {numbers.map((value, index) => <span key={value}>
            {index > 0 && value - numbers[index - 1] > 1 && <span aria-hidden="true">…</span>}
            <button disabled={loading} aria-label={`Página ${value}`} aria-current={page === value ? "page" : undefined} onClick={() => setPage(value)}>{value}</button>
          </span>)}
          <button disabled={page >= pages || loading} onClick={() => setPage(page + 1)} aria-label="Página siguiente">›</button>
        </nav>
      </footer>
    </section>
  </div>;
}
