"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { errorMessage, money, type Order } from "@/lib/operations";
import { useAdmin } from "./AdminSession";
import OwnerIcon from "./OwnerIcon";
import admin from "./Admin.module.css";
import styles from "./Customers.module.css";

type Row = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  purchases: number;
  total: string;
  segment: string;
  last_purchase: string | null;
  created_at: string;
  is_active: boolean;
};

type Editor = { row: Row | null; mode: "edit" | "view" | "status" };
const zone = "America/Lima";
const month = new Intl.DateTimeFormat("es-PE", { timeZone: zone, year: "numeric", month: "numeric" });
const date = new Intl.DateTimeFormat("es-PE", { timeZone: zone, dateStyle: "short" });
const pageSize = 6;
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export default function Customers() {
  const user = useAdmin();
  const canWrite = user.permissions.includes("orders:write");
  const canReadOrders = user.permissions.includes("orders:read");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [query, setQuery] = useState("");
  const [segment, setSegment] = useState("");
  const [purchase, setPurchase] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [history, setHistory] = useState<Order[] | null>(null);
  const [dialogError, setDialogError] = useState("");
  const [saving, setSaving] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const currentMonth = month.format(new Date());

  const load = useCallback(async (signal?: AbortSignal) => {
    setError("");
    try {
      const { data } = await api.get<Row[]>("/reports/customers", { signal });
      if (!signal?.aborted) setRows(data);
    } catch (cause) {
      if (!signal?.aborted) setError(errorMessage(cause));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (editor && !dialog.current?.open) dialog.current?.showModal();
  }, [editor]);

  useEffect(() => {
    if (editor?.mode !== "view" || !editor.row || !canReadOrders) return;
    const controller = new AbortController();
    void api.get<Order[]>(`/orders?customer_id=${editor.row.id}&page_size=10`, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setHistory(data); })
      .catch(cause => { if (!controller.signal.aborted) setDialogError(errorMessage(cause)); });
    return () => controller.abort();
  }, [editor, canReadOrders]);

  const open = (next: Editor) => {
    setDialogError("");
    setHistory(null);
    setEditor(next);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor || !canWrite || saving) return;
    const form = new FormData(event.currentTarget);
    const field = (key: string) => String(form.get(key) ?? "").trim();
    const payload = { name: field("name"), email: field("email") || null, phone: field("phone") || null };
    if (editor.mode === "edit" && !payload.name) { setDialogError("Ingresa el nombre del cliente."); return; }

    setSaving(true);
    setDialogError("");
    try {
      if (editor.row) {
        await api.patch(`/customers/${editor.row.id}`, editor.mode === "status" ? { is_active: !editor.row.is_active } : payload);
      } else {
        await api.post("/customers", payload);
        setQuery("");
        setSegment("");
        setPurchase("");
        setPage(1);
      }
      dialog.current?.close();
      await load();
    } catch (cause) {
      setDialogError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  const metrics = [
    { label: "Total de clientes", icon: "users", count: rows?.length },
    { label: "Con compras", icon: "bag", count: rows?.filter(row => row.purchases > 0).length },
    { label: "Clientes frecuentes", icon: "trophy", count: rows?.filter(row => row.purchases >= 4).length },
    { label: "Nuevos este mes", icon: "users", count: rows?.filter(row => month.format(new Date(row.created_at)) === currentMonth).length },
  ];
  const filtered = (rows ?? []).filter(row => {
    if (segment && (segment === "Inactivo" ? row.is_active : !row.is_active || row.segment !== segment)) return false;
    if (purchase === "with" && !row.purchases) return false;
    if (purchase === "without" && row.purchases) return false;
    if (purchase === "month" && (!row.last_purchase || month.format(new Date(row.last_purchase)) !== currentMonth)) return false;
    return normalize([row.name, row.email, row.phone, row.is_active ? row.segment : "Inactivo", row.purchases >= 4 ? "Frecuente" : ""].join(" ")).includes(normalize(query));
  });
  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, lastPage);
  const offset = (currentPage - 1) * pageSize;
  const visible = filtered.slice(offset, offset + pageSize);

  return <div className={styles.page}>
    <nav className={styles.crumb} aria-label="Ruta de clientes"><Link href="/admin">Panel de Gestión</Link><span aria-hidden="true">›</span><strong aria-current="page">Clientes</strong></nav>
    <header className={styles.hero}>
      <h1>Clientes</h1>
      <p>Gestiona tus clientes, revisa sus compras y mantén su información actualizada.</p>
      <div className={styles.art} aria-hidden="true"><Image src="/products/floating/polera-osito.webp" alt="" fill sizes="210px" /></div>
      <div className={styles.metrics}>
        {metrics.map(({ label, icon, count }) => <article key={label} title={label === "Clientes frecuentes" ? "Clientes con cuatro compras o más" : undefined}>
          <span><OwnerIcon name={icon} /></span><div>{label}<strong>{count ?? "—"}</strong></div>
        </article>)}
      </div>
    </header>
    <section className={styles.panel} aria-label="Listado de clientes">
      <div className={styles.toolbar}>
        <label className={styles.search}><OwnerIcon name="search" /><input aria-label="Buscar clientes" placeholder="Buscar por nombre, correo o segmento…" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} /></label>
        <select aria-label="Filtrar por segmento" value={segment} onChange={event => { setSegment(event.target.value); setPage(1); }}>
          <option value="">Todos los segmentos</option>
          {["Recurrente", "Primera compra", "Sin compras", "Inactivo"].map(value => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Filtrar por compras" value={purchase} onChange={event => { setPurchase(event.target.value); setPage(1); }}>
          <option value="">Todas las compras</option><option value="with">Con compras</option><option value="without">Sin compras</option><option value="month">Compraron este mes</option>
        </select>
        {canWrite && <button className={styles.primary} type="button" onClick={() => open({ mode: "edit", row: null })}>＋ Nuevo cliente</button>}
      </div>
      {error && <p className={admin.error} role="alert">{error} <button type="button" onClick={() => void load()}>Reintentar</button></p>}
      <div className={styles.tableFrame}>
        <table className={admin.table}>
          <thead><tr><th>Cliente</th><th>Contacto</th><th>Compras</th><th>Total</th><th>Segmento</th><th>Última compra</th><th>Acciones</th></tr></thead>
          <tbody>{visible.map(row => <tr key={row.id}>
            <td><div className={styles.person}><span className={styles.avatar} data-tone={row.id % 4} aria-hidden="true">{Array.from(row.name)[0]?.toUpperCase()}</span><strong>{row.name}</strong>{row.is_active && row.purchases >= 4 && <span className={styles.frequent}>★ Frecuente</span>}</div></td>
            <td><div className={styles.contact}>
              {row.email && <a href={`mailto:${row.email}`}>✉ {row.email}</a>}
              {row.phone && <a href={`tel:${row.phone}`}>☎ {row.phone}</a>}
              {!row.email && !row.phone && <span>Sin contacto registrado</span>}
            </div></td>
            <td><strong>{row.purchases}</strong></td><td><strong>{money(row.total)}</strong></td>
            <td><span className={styles.segment}>{row.is_active ? row.segment : "Inactivo"}</span></td>
            <td>{row.last_purchase ? date.format(new Date(row.last_purchase)) : "—"}</td>
            <td><div className={styles.actions}>
              <button type="button" title="Ver cliente" aria-label={`Ver a ${row.name}`} onClick={() => open({ mode: "view", row })}><OwnerIcon name="orders" /></button>
              {canWrite && <><button type="button" title="Editar cliente" aria-label={`Editar a ${row.name}`} onClick={() => open({ mode: "edit", row })}>✎</button>
              <button type="button" className={styles.statusAction} title={row.is_active ? "Desactivar cliente" : "Reactivar cliente"} aria-label={`${row.is_active ? "Desactivar" : "Reactivar"} a ${row.name}`} onClick={() => open({ mode: "status", row })}>{row.is_active ? "⊖" : "↺"}</button></>}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!rows && !error && <p role="status">Cargando clientes…</p>}
      {rows && !filtered.length && <p className={admin.empty}>No se encontraron clientes.</p>}
      {filtered.length > 0 && <footer className={styles.pagination}>
        <span>Mostrando {offset + 1}–{offset + visible.length} de {filtered.length} clientes</span>
        <nav aria-label="Páginas de clientes">
          <button type="button" disabled={currentPage === 1} aria-label="Página anterior" onClick={() => setPage(currentPage - 1)}>‹</button>
          {Array.from({ length: Math.min(5, lastPage) }, (_, index) => Math.max(1, Math.min(currentPage - 2, lastPage - 4)) + index).map(value => <button type="button" key={value} aria-current={currentPage === value ? "page" : undefined} onClick={() => setPage(value)}>{value}</button>)}
          <button type="button" disabled={currentPage === lastPage} aria-label="Página siguiente" onClick={() => setPage(currentPage + 1)}>›</button>
        </nav>
      </footer>}
    </section>

    <dialog ref={dialog} className={styles.dialog} aria-labelledby="client-dialog-title" onCancel={event => { if (saving) event.preventDefault(); }} onClose={() => setEditor(null)}>
      {editor && <>
        <div className={styles.dialogHead}>
          <h2 id="client-dialog-title">{editor.mode === "view" ? editor.row?.name : editor.mode === "status" ? (editor.row?.is_active ? "Desactivar cliente" : "Reactivar cliente") : editor.row ? "Editar cliente" : "Nuevo cliente"}</h2>
          <button type="button" aria-label="Cerrar" disabled={saving} onClick={() => dialog.current?.close()}>×</button>
        </div>
        {dialogError && <p className={admin.error} role="alert">{dialogError}</p>}
        {editor.mode === "view" && editor.row ? <>
          <p>{[editor.row.email, editor.row.phone].filter(Boolean).join(" · ") || "Sin contacto registrado"}</p>
          <p>{editor.row.purchases} compras registradas · {money(editor.row.total)}</p>
          {canReadOrders && <><h3>Pedidos recientes</h3>
            {history === null && !dialogError && <p role="status">Cargando pedidos…</p>}
            {history?.length === 0 && <p>Sin pedidos registrados.</p>}
            {history && history.length > 0 && <ul className={styles.history}>{history.map(order => <li key={order.id}><strong>{order.code}</strong><span>{date.format(new Date(order.created_at))} · {money(order.total)}</span></li>)}</ul>}
          </>}
        </> : <form className={styles.form} onSubmit={save}>
          {editor.mode === "status" ? <p>{editor.row?.name}. Los pedidos y el historial de compras se conservan.</p> : <>
            <label>Nombre<input name="name" required maxLength={150} defaultValue={editor.row?.name ?? ""} /></label>
            <label>Correo<input name="email" type="email" maxLength={200} defaultValue={editor.row?.email ?? ""} /></label>
            <label>Teléfono<input name="phone" type="tel" maxLength={40} defaultValue={editor.row?.phone ?? ""} /></label>
          </>}
          <button className={styles.primary} type="submit" disabled={saving}>{saving ? "Guardando…" : "Confirmar"}</button>
        </form>}
      </>}
    </dialog>
  </div>;
}
