"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { errorMessage, money, type Order } from "@/lib/operations";
import { useAdmin } from "./AdminSession";
import OwnerIcon from "./OwnerIcon";
import styles from "./Admin.module.css";
import panel from "./Orders.module.css";

type OrderRow = Order & { customer_name: string | null; product_names: string[]; sale_at: string | null };
const timeZone = "America/Lima";
const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const date = new Intl.DateTimeFormat("es-PE", { timeZone, dateStyle: "medium", timeStyle: "short" });
const statuses: Record<string, string> = {
  DRAFT: "Pendiente",
  CONFIRMED: "Confirmado",
  COMPLETED: "Completado",
  CANCELLED: "Cancelado",
};

const filters = [
  ["all", "Todos", "layers"],
  ["DRAFT", "Pendientes", "orders"],
  ["paid", "Pagados", "cart"],
  ["CONFIRMED", "Confirmados", "box"],
  ["COMPLETED", "Completados", "orders"],
  ["CANCELLED", "Cancelados", "orders"],
];

function paid(order: OrderRow) {
  return !!order.sale_at && order.status !== "CANCELLED";
}

function matchesStatus(order: OrderRow, status: string) {
  return status === "all" || (status === "paid" ? paid(order) : order.status === status);
}

function channel(order: Order) {
  if (order.code.startsWith("POS-")) return "Mostrador";
  if (order.delivery_name || order.delivery_address) return "Tienda web";
  return "Sin especificar";
}

function client(order: OrderRow) {
  return order.customer_name || (channel(order) === "Mostrador" ? "Venta de mostrador" : "Sin cliente");
}

function payment(order: OrderRow) {
  if (paid(order)) return "Pagado";
  if (order.status === "CANCELLED") return "Cancelado";
  return "Por confirmar";
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function exportOrders(rows: OrderRow[]) {
  const escapeCell = (value: string) => {
    const safe = /^[\t\r\n]|^\s*[=+@-]/.test(value) ? "'" + value : value;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const csv = [["Pedido", "Cliente", "Fecha", "Estado", "Pago", "Canal", "Total PEN"], ...rows.map(row => [
    row.code, client(row), date.format(new Date(row.created_at)), statuses[row.status] ?? row.status,
    payment(row), channel(row), Number(row.total).toFixed(2),
  ])].map(line => line.map(escapeCell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "pedidos.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Orders() {
  const user = useAdmin();
  const canWrite = user.permissions.includes("orders:write");
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [selected, setSelected] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("all");
  const [salesChannel, setSalesChannel] = useState("");
  const [customer, setCustomer] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [reason, setReason] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const result: OrderRow[] = [];
      let next = 1;
      let pages = 1;
      do {
        const { data, meta } = await api.get<OrderRow[]>(`/orders?dashboard=true&page=${next}&page_size=100`, { signal });
        result.push(...data);
        pages = meta?.total_pages ?? 1;
        next += 1;
      } while (next <= pages);
      if (!signal?.aborted) setRows([...new Map(result.map(row => [row.id, row])).values()]);
    } catch (cause) {
      if (!signal?.aborted) setError(errorMessage(cause));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function detail(id: number) {
    setBusy(true);
    setDetailError("");
    setReason("");
    try {
      setSelected((await api.get<Order>(`/orders/${id}`)).data);
      dialog.current?.showModal();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function act(action: "confirm" | "complete" | "cancel") {
    if (busy || !selected) return;
    setBusy(true);
    setDetailError("");
    try {
      await api.post(`/orders/${selected.id}/${action}`, action === "cancel" ? { reason } : undefined);
      const { data } = await api.get<Order>(`/orders/${selected.id}`);
      setSelected(data);
    } catch (cause) {
      setDetailError(errorMessage(cause));
    } finally {
      await load();
      setBusy(false);
    }
  }

  const today = day.format(new Date());
  const cutoff = period === "all" ? "" : day.format(new Date(Date.now() - (Number(period) - 1) * 86400000));
  const query = normalize(search);
  const baseRows = rows.filter(row =>
    (!cutoff || day.format(new Date(row.created_at)) >= cutoff) &&
    (!salesChannel || channel(row) === salesChannel) &&
    (!customer || String(row.customer_id) === customer) &&
    (!query || normalize([row.code, client(row), ...row.product_names].join(" ")).includes(query))
  );
  const matching = baseRows.filter(row => matchesStatus(row, status));
  const clients = [...new Map(rows.flatMap(row => row.customer_id === null ? [] : [[row.customer_id, client(row)] as const])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], "es"));
  const channels = [...new Set(rows.map(channel))];
  const pages = Math.max(1, Math.ceil(matching.length / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  const visible = matching.slice(start, start + pageSize);
  const pageNumbers = [...new Set([1, current - 1, current, current + 1, pages])].filter(number => number >= 1 && number <= pages).sort((a, b) => a - b);
  const metrics = [
    ["Pedidos de hoy", rows.filter(row => day.format(new Date(row.created_at)) === today).length, "box"],
    ["Ventas del día", money(rows.reduce((cents, row) => paid(row) && row.sale_at && day.format(new Date(row.sale_at)) === today ? cents + Math.round(Number(row.total) * 100) : cents, 0) / 100), "cart"],
    ["Pendientes", rows.filter(row => row.status === "DRAFT").length, "orders"],
    ["Completados", rows.filter(row => row.status === "COMPLETED").length, "bag"],
  ];

  return <div className={panel.page}>
    <nav className={panel.breadcrumb} aria-label="Ruta de pedidos">
      <Link href="/admin">Panel de Gestión</Link><span aria-hidden="true">›</span>
      <span>Ventas</span><span aria-hidden="true">›</span><strong aria-current="page">Pedidos</strong>
    </nav>
    <header className={panel.header}>
      <span className={panel.titleIcon}><OwnerIcon name="cart" /></span>
      <div><h1>Pedidos y ventas</h1><p>Confirma los pagos, gestiona los pedidos y revisa el historial de ventas.</p></div>
      <div className={panel.headerActions}>
        <button className={panel.outline} disabled={loading || !!error || !matching.length} onClick={() => exportOrders(matching)}>↓ Exportar</button>
        {user.permissions.includes("sales:write") && <Link className={panel.primary} href="/admin/caja">＋ Nuevo pedido</Link>}
      </div>
    </header>

    <section className={panel.metrics} aria-label="Indicadores de pedidos">
      {metrics.map(([label, value, icon]) => <article key={label}><span><OwnerIcon name={String(icon)} /></span><div><strong>{label}</strong><b>{loading && !rows.length ? "—" : value}</b></div></article>)}
    </section>

    <section className={panel.card} aria-label="Historial de pedidos">
      <div className={panel.tabs} role="group" aria-label="Estado del pedido">
        {filters.map(([key, label, icon]) => <button key={key} aria-pressed={status === key} onClick={() => { setStatus(key); setPage(1); }}>
          <OwnerIcon name={icon} /> {label} ({baseRows.filter(row => matchesStatus(row, key)).length})
        </button>)}
      </div>
      <div className={panel.filters}>
        <label className={panel.search}><OwnerIcon name="search" /><input aria-label="Buscar pedidos" placeholder="Buscar por pedido, cliente o producto…" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
        <select aria-label="Periodo" value={period} onChange={event => { setPeriod(event.target.value); setPage(1); }}>
          <option value="all">Todas las fechas</option><option value="1">Hoy</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option>
        </select>
        <select aria-label="Canal de venta" value={salesChannel} onChange={event => { setSalesChannel(event.target.value); setPage(1); }}>
          <option value="">Todos los canales</option>{channels.map(value => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Cliente" value={customer} onChange={event => { setCustomer(event.target.value); setPage(1); }}>
          <option value="">Todos los clientes</option>{clients.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>
      {error && <p className={styles.error} role="alert">{error} <button className={panel.outline} disabled={loading} onClick={() => void load()}>Reintentar</button></p>}
      <div className={styles.tableWrap}>
        <table className={panel.table}>
          <thead><tr><th>Pedido</th><th>Cliente</th><th>Fecha</th><th>Estado</th><th>Pago</th><th>Total</th><th>Acciones</th></tr></thead>
          <tbody>{visible.map(row => <tr key={row.id}>
            <td><span className={panel.code}><OwnerIcon name="box" /><strong>{row.code}</strong></span></td>
            <td>{client(row)}</td><td>{date.format(new Date(row.created_at))}</td>
            <td><span className={panel.pill} data-state={row.status}>{statuses[row.status] ?? row.status}</span></td>
            <td><span className={panel.pill} data-state={paid(row) ? "COMPLETED" : "payment"}>{payment(row)}</span></td>
            <td><strong>{money(row.total)}</strong></td>
            <td><div className={panel.rowActions}>
              <button className={panel.outline} disabled={busy} onClick={() => void detail(row.id)} aria-label={`Ver ${row.code}`}>Ver</button>
              {canWrite && ["DRAFT", "CONFIRMED"].includes(row.status) && <button className={panel.outline} disabled={busy} onClick={() => void detail(row.id)} aria-label={`Gestionar ${row.code}`}>Gestionar</button>}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>
      {loading && <p className={styles.empty} role="status">Cargando pedidos…</p>}
      {!loading && !error && visible.length === 0 && <p className={styles.empty}>No se encontraron pedidos.</p>}
      <footer className={panel.pagination}>
        <span aria-live="polite">Mostrando {visible.length ? `${start + 1}–${start + visible.length}` : "0"} de {matching.length} pedidos</span>
        <nav aria-label="Páginas de pedidos">
          <button aria-label="Página anterior" disabled={current <= 1} onClick={() => setPage(current - 1)}>‹</button>
          {pageNumbers.map((number, index) => <span key={number}>
            {index > 0 && number - pageNumbers[index - 1] > 1 && <span aria-hidden="true">…</span>}
            <button aria-label={`Página ${number}`} aria-current={current === number ? "page" : undefined} onClick={() => setPage(number)}>{number}</button>
          </span>)}
          <button aria-label="Página siguiente" disabled={current >= pages} onClick={() => setPage(current + 1)}>›</button>
        </nav>
        <label>Mostrar <select aria-label="Pedidos por página" value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>
          {[8, 16, 32].map(size => <option key={size} value={size}>{size} por página</option>)}
        </select></label>
      </footer>
    </section>

    <dialog ref={dialog} className={panel.dialog} aria-labelledby="order-detail-title" onCancel={event => { if (busy) event.preventDefault(); }}>
      {selected && <>
        <header><h2 id="order-detail-title">{selected.code}</h2><button className={panel.outline} disabled={busy} onClick={() => dialog.current?.close()}>Cerrar</button></header>
        <p>{statuses[selected.status] ?? selected.status} · {money(selected.total)}</p>
        {detailError && <p className={styles.error} role="alert">{detailError}</p>}
        {selected.items?.length === 0 && <p>Este pedido aún no tiene prendas.</p>}
        <ul className={panel.items}>{selected.items?.map((item, index) => <li key={index}>
          <strong>{item.name ?? "Prenda"}</strong> {[item.size && `T${item.size}`, item.color].filter(Boolean).join(" · ")} · {item.quantity} × {money(item.unit_price)}
        </li>)}</ul>
        {channel(selected) !== "Mostrador" && (selected.delivery_name || selected.delivery_phone || selected.delivery_address) && <section>
          <h3>Datos para coordinar la entrega</h3><p>{selected.delivery_name}<br />{selected.delivery_phone}<br />{selected.delivery_address}</p>
        </section>}
        {canWrite && selected.status === "DRAFT" && <>
          <button className={panel.primary} disabled={busy} onClick={() => void act("confirm")}>Confirmar venta y descontar stock</button>
          <form className={panel.cancel} onSubmit={event => { event.preventDefault(); void act("cancel"); }}>
            <label>Motivo de cancelación<input required minLength={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
            <button className={styles.danger} disabled={busy}>Cancelar pedido</button>
          </form>
        </>}
        {canWrite && selected.status === "CONFIRMED" && <button className={panel.primary} disabled={busy} onClick={() => void act("complete")}>Cerrar pedido</button>}
      </>}
    </dialog>
  </div>;
}
