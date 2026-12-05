"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { errorMessage, money, type Overview } from "@/lib/operations";
import OwnerIcon from "./OwnerIcon";
import styles from "./OwnerDashboard.module.css";

type Monthly = { month: string; total: string | number; count: number };
type OwnerOverview = Omit<Overview, "monthly"> & {
  as_of_month: string; sales_month: string | number; sales_growth_percent: string | number | null;
  pending_fabric_purchases: number; monthly: Monthly[];
  top_products_month: { id: number; sku: string; name: string; image_url: string | null; quantity: number; unit_price: string | number; total: string | number }[];
  recent_orders: { id: number; code: string; customer: string; quantity: number; total: string | number; status: string; demo: boolean }[];
};
const statuses: Record<string, string> = { DRAFT: "Pendiente", CONFIRMED: "Confirmado", COMPLETED: "Completado", CANCELLED: "Cancelado" };

function SalesChart({ monthly }: { monthly: Monthly[] }) {
  const [active, setActive] = useState<number | null>(null);
  const index = active !== null && active < monthly.length ? active : monthly.length - 1;
  const maximum = Math.ceil(Math.max(50, ...monthly.map(month => Number(month.total))) * 1.12 / 50) * 50;
  const points = monthly.map((month, i) => ({ ...month, x: 85 + i * 680 / Math.max(1, monthly.length - 1), y: 225 - Number(month.total) / maximum * 180 }));
  const line = points.map((point, i) => i === 0 ? `M${point.x},${point.y}` : `C${(points[i - 1].x + point.x) / 2},${points[i - 1].y} ${(points[i - 1].x + point.x) / 2},${point.y} ${point.x},${point.y}`).join(" ");
  const current = points[index];
  return <figure className={styles.salesChart} aria-label="Importe y número de ventas confirmadas por mes">
    <svg viewBox="0 0 800 265" role="group" aria-label="Gráfica interactiva de ventas">
      <defs><linearGradient id="owner-line" x1="0" x2="1"><stop stopColor="#f42ab1" /><stop offset="1" stopColor="#a02df5" /></linearGradient><linearGradient id="owner-area" x2="0" y2="1"><stop stopColor="#c754f2" stopOpacity=".3" /><stop offset="1" stopColor="#f4b9eb" stopOpacity=".1" /></linearGradient></defs>
      {[0, .25, .5, .75, 1].map(tick => <g key={tick}><line x1="85" x2="765" y1={225 - tick * 180} y2={225 - tick * 180} stroke="#eee6f7" /><text x="72" y={230 - tick * 180} textAnchor="end">{money(maximum * tick).replace(/\.00$/, "")}</text></g>)}
      {points.length > 0 && <><path d={`${line} L765,225 L85,225 Z`} fill="url(#owner-area)" /><path d={line} fill="none" stroke="url(#owner-line)" strokeWidth="3" /></>}
      {points.map((point, i) => <g key={point.month}><text x={point.x} y="251" textAnchor="middle">{new Date(`${point.month}-01T12:00:00-05:00`).toLocaleDateString("es-PE", { month: "short" }).replace(".", "")}</text><circle cx={point.x} cy={point.y} r={index === i ? 8 : 6} fill={i === points.length - 1 ? "#a02df5" : "#e731b8"} stroke="white" strokeWidth="2" tabIndex={0} role="button" aria-label={`${point.month}: ${point.count} ventas, ${money(point.total)}`} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)} onKeyDown={event => { if (event.key === "ArrowRight" || event.key === "ArrowLeft") { event.preventDefault(); setActive((i + (event.key === "ArrowRight" ? 1 : points.length - 1)) % points.length); } }}><title>{point.month}: {point.count} ventas · {money(point.total)}</title></circle></g>)}
      {current && <g className={styles.chartTooltip} transform={`translate(${Math.min(657, Math.max(85, current.x - 55))},${Math.max(4, current.y - 47)})`} aria-hidden="true"><rect width="108" height="32" rx="7" fill="#b42dd6" /><text x="54" y="21" textAnchor="middle" fill="white">{money(current.total)}</text></g>}
    </svg>
    <table className={styles.srOnly}><caption>Ventas confirmadas por mes</caption><thead><tr><th>Mes</th><th>Ventas</th><th>Importe</th></tr></thead><tbody>{monthly.map(month => <tr key={month.month}><th>{month.month}</th><td>{month.count}</td><td>{money(month.total)}</td></tr>)}</tbody></table>
  </figure>;
}

export default function OwnerDashboard() {
  const [data, setData] = useState<OwnerOverview | null>(null);
  const [months, setMonths] = useState(6);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    api.get<OwnerOverview>(`/reports/overview?months=${months}`, { signal: controller.signal, cache: "no-store" }).then(({ data }) => { if (!controller.signal.aborted) setData(data); }).catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause)); });
    return () => controller.abort();
  }, [months, attempt]);
  const growth = data?.sales_growth_percent == null ? null : Number(data.sales_growth_percent);
  const metrics = data ? [
    { icon: "cart", label: "Ventas del mes", value: money(data.sales_month), caption: growth === null ? "Sin ventas el mes anterior" : `${growth >= 0 ? "+" : ""}${growth.toFixed(1)}% vs. mes anterior`, color: "pink" },
    { icon: "box", label: "Pedidos pendientes", value: data.pending_orders, caption: "Pedidos sin confirmar", color: "purple" },
    { icon: "users", label: "Clientes", value: data.customers, caption: "Clientes registrados", color: "blue" },
    { icon: "layers", label: "Unidades en almacén", value: data.stock_units.toLocaleString("es-PE"), caption: "Disponibles para vender", color: "green" },
  ] : [];
  return <div className={styles.dashboard}>
    <div className={styles.heading}><div><h1>¡Bienvenido, Dueño! <span aria-hidden="true">👋</span></h1><p>Aquí tienes un resumen general de tu negocio.</p></div></div>
    {error && <div className={styles.error} role="alert">{error} <button onClick={() => setAttempt(attempt + 1)}>Reintentar</button></div>}
    {!data && !error && <p role="status">Cargando resultados del negocio…</p>}
    {data && <>
      <div className={styles.metrics}>{metrics.map(metric => <article className={styles.metric} data-color={metric.color} key={metric.label}><span className={styles.metricIcon}><OwnerIcon name={metric.icon} /></span><div><h2>{metric.label}</h2><strong>{metric.value}</strong><p>{metric.caption}</p></div><span className={styles.metricWatermark} aria-hidden="true"><OwnerIcon name={metric.icon} /></span></article>)}</div>
      <div className={styles.mainGrid}>
        <section id="ventas" className={`${styles.card} ${styles.chartCard}`}><header className={styles.cardHeading}><span className={styles.pink}><OwnerIcon name="chart" /></span><div><h2>Ventas por mes</h2><p>Comparativa de ventas en los últimos {months} meses</p></div><label className={styles.period}><span className={styles.srOnly}>Periodo de ventas</span><select value={months} onChange={event => setMonths(Number(event.target.value))}><option value={3}>Últimos 3 meses</option><option value={6}>Últimos 6 meses</option><option value={12}>Últimos 12 meses</option></select></label></header><SalesChart monthly={data.monthly} /></section>
        <section className={`${styles.card} ${styles.production}`}><header className={styles.cardHeading}><span><OwnerIcon name="factory" /></span><div><h2>Producción y materiales</h2></div></header><div className={styles.productionRows}>{[["shirt", "Confecciones activas", data.active_production, "/admin/produccion"], ["fabric", "Tela disponible", `${Number(data.fabric_meters).toLocaleString("es-PE")} m`, "/admin/telas"], ["truck", "Pedidos de tela", data.pending_fabric_purchases, "/admin/compras"]].map(([icon, label, value, href]) => <Link key={String(label)} href={String(href)}><OwnerIcon name={String(icon)} /><span>{label}</span><strong>{value}</strong></Link>)}</div><div className={styles.productionArt} aria-hidden="true"><span /><span /><span /><Image src="/products/floating/polera-osito.webp" alt="" fill sizes="240px" /></div></section>
      </div>
      <div className={styles.lowerGrid}>
        <section className={styles.card}><header className={styles.cardHeading}><span><OwnerIcon name="trophy" /></span><div><h2>Prendas más vendidas</h2><p>Top 3 del mes</p></div></header><div className={styles.bestSellers}>{data.top_products_month.length ? data.top_products_month.map((product, index) => <Link key={product.id} href={`/admin/productos/${product.id}`}><span className={styles.medal} data-rank={index + 1}>{index + 1}</span><Image src={product.image_url ?? `/products/floating/${product.sku}.webp`} unoptimized alt="" width={64} height={70} /><div><h3>{product.name}</h3><p>{product.quantity} {product.quantity === 1 ? "unidad" : "unidades"}</p></div><strong title="Precio medio de venta">{money(product.unit_price)}</strong></Link>) : <p className={styles.empty}>Todavía no hay ventas este mes.</p>}</div></section>
        <section className={styles.card}><header className={styles.cardHeading}><span><OwnerIcon name="bag" /></span><div><h2>Pedidos recientes</h2><p>Últimos pedidos registrados</p></div><Link className={styles.viewAll} href="/admin/pedidos">Ver todos</Link></header><div className={styles.orders}>{data.recent_orders.length ? data.recent_orders.slice(0, 3).map(order => <Link href="/admin/pedidos" key={order.id}><span className={styles.orderIcon}><OwnerIcon name="box" /></span><div className={styles.orderCode}><h3>{order.code}</h3><p>{order.customer}</p></div><div><strong>{money(order.total)}</strong><p>{order.quantity} {order.quantity === 1 ? "prenda" : "prendas"}</p></div><span className={styles.orderStatus} data-status={order.status}>{statuses[order.status] ?? order.status}</span></Link>) : <p className={styles.empty}>Todavía no hay pedidos registrados.</p>}</div></section>
      </div>
    </>}
  </div>;
}
