"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { errorMessage, STAGES, type Batch, type Fabric, type Cut } from "@/lib/operations";
import type { VariantOption } from "./Materials";
import { useAdmin } from "./AdminSession";
import ProductionArt, { ProductionIcon as Icon } from "./ProductionArt";
import ProductionPeriod, { type Period } from "./ProductionPeriod";
import styles from "./Production.module.css";

type ProductionVariant = VariantOption & { image_url?: string | null };
type Event = { id: number; stage: string; note: string; actor_id: number; created_at: string };
const STATUS_LABELS: Record<string, string> = { PLANNED: "Planificada", IN_PROGRESS: "En proceso", COMPLETED: "Completada", CANCELLED: "Cancelada" };
const PROGRESS: Record<string, number> = { NEGOTIATION: 0, MATERIAL_READY: 20, CUTTING: 40, SEWING: 60, PRINTING: 65, QUALITY: 70, READY_TO_STOCK: 90, COMPLETED: 100 };
const FILTERS = [
  { key: "all", label: "Todos", icon: "grid" },
  { key: "PLANNED", label: "Planificadas", icon: "calendar" },
  { key: "CUTTING", label: "Corte", icon: "scissors" },
  { key: "SEWING", label: "Costura", icon: "needle" },
  { key: "PRINTING", label: "Acabado", icon: "shirt", optional: true },
  { key: "QUALITY", label: "Control de calidad", icon: "shield" },
  { key: "READY_TO_STOCK", label: "Para almacén", icon: "layers", optional: true },
  { key: "COMPLETED", label: "Completadas", icon: "check" },
  { key: "CANCELLED", label: "Canceladas", icon: "orders", optional: true },
];
const monthFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit" });
function progress(batch: Batch) { return batch.status === "COMPLETED" ? 100 : PROGRESS[batch.workflow_stage ?? ""] ?? (batch.status === "IN_PROGRESS" ? 50 : 0); }
function matches(batch: Batch, filter: string) { return filter === "all" || (["PLANNED", "COMPLETED", "CANCELLED"].includes(filter) ? batch.status === filter : batch.status === "IN_PROGRESS" && batch.workflow_stage === filter); }
async function allBatches() {
  const first = await api.get<Batch[]>("/production-orders?page_size=100");
  const batches = [...first.data];
  for (let page = 2; page <= Number(first.meta.total_pages ?? 1); page++) batches.push(...(await api.get<Batch[]>(`/production-orders?page_size=100&page=${page}`)).data);
  return batches;
}

export default function Production() {
  const user = useAdmin(), canWrite = user.permissions.includes("production:write");
  const [batches, setBatches] = useState<Batch[]>([]), [variants, setVariants] = useState<ProductionVariant[]>([]), [fabrics, setFabrics] = useState<Fabric[]>([]);
  const [selected, setSelected] = useState<Batch | null>(null), [events, setEvents] = useState<Event[]>([]), [cuts, setCuts] = useState<Cut[]>([]);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [creating, setCreating] = useState(false), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const [loading, setLoading] = useState(true), [detailLoading, setDetailLoading] = useState<number | null>(null), [filter, setFilter] = useState("all"), [period, setPeriod] = useState<Period>("all");
  const detailRequest = useRef(0), detailPanel = useRef<HTMLElement>(null);
  async function load() {
    setLoading(true);
    try {
      const [b, v, f] = await Promise.all([allBatches(), api.get<ProductionVariant[]>("/operations/variants"), api.get<Fabric[]>("/fabrics?page_size=100")]);
      setBatches(b); setVariants(v.data); setFabrics(f.data);
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); return () => { detailRequest.current++; }; }, []);
  useEffect(() => {
    if (selected) { detailPanel.current?.focus({ preventScroll: true }); detailPanel.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }); }
  }, [selected?.id]);
  async function detail(id: number) {
    const request = ++detailRequest.current;
    setDetailLoading(id); setError(""); setNote("");
    try {
      const [b, e, c] = await Promise.all([api.get<Batch>(`/production-orders/${id}`), api.get<Event[]>(`/production-orders/${id}/events`), api.get<Cut[]>(`/fabric-cuts?production_order_id=${id}`)]);
      if (detailRequest.current === request) { setSelected(b.data); setEvents(e.data); setCuts(c.data); }
    } catch (cause) { if (detailRequest.current === request) setError(errorMessage(cause)); }
    finally { if (detailRequest.current === request) setDetailLoading(null); }
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const variant = Number(fields.variant_id), fabric = Number(fields.fabric_id);
      const existing = (await api.get<{ fabric_id: number }[]>(`/variants/${variant}/consumption`)).data;
      if (!existing.some(item => item.fabric_id === fabric)) await api.post("/consumption", { variant_id: variant, fabric_id: fabric, meters_per_unit: fields.meters_per_unit });
      const { data } = await api.post<Batch>("/production-orders", { variant_id: variant, quantity: Number(fields.quantity), notes: fields.notes });
      setCreating(false); setNotice("Confección creada. Ya puedes negociar la compra o usar tela disponible."); await load(); await detail(data.id);
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function action(action: string) {
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try { await api.post(`/production-orders/${selected.id}/${action}`, action === "cancel" ? { reason: note } : { note }); setNote(""); setNotice("La operación quedó registrada."); await load(); await detail(selected.id); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  const inPeriod = batches.filter(batch => period === "all" || (period === "month" ? monthFormat.format(new Date(batch.created_at)) === monthFormat.format(new Date()) : new Date(batch.created_at).getTime() >= Date.now() - 30 * 86400000));
  const rows = inPeriod.filter(batch => matches(batch, filter)).sort((a, b) => b.id - a.id);
  const active = inPeriod.filter(batch => ["PLANNED", "IN_PROGRESS"].includes(batch.status));
  const completed = inPeriod.filter(batch => batch.status === "COMPLETED");
  const pendingUnits = active.reduce((sum, batch) => sum + batch.quantity, 0), finishedUnits = completed.reduce((sum, batch) => sum + batch.quantity, 0);
  const metrics = [
    { title: "Lotes activos", value: active.length, icon: "layers", color: "purple", detail: `${inPeriod.filter(batch => batch.status === "PLANNED").length} en planificación` },
    { title: "En proceso", value: inPeriod.filter(batch => batch.status === "IN_PROGRESS").length, icon: "gear", color: "pink", detail: "En corte, costura o acabado" },
    { title: "Completadas", value: completed.length, icon: "check", color: "green", detail: `${finishedUnits} ${finishedUnits === 1 ? "unidad ingresada" : "unidades ingresadas"} al almacén` },
    { title: "Unidades planificadas", value: pendingUnits + finishedUnits, icon: "box", color: "orange", detail: `${pendingUnits} pendientes · ${finishedUnits} ${finishedUnits === 1 ? "terminada" : "terminadas"}` },
  ];
  return <div className={styles.page}>
    <header className={styles.heading}>
      <div className={styles.title}><span className={styles.titleIcon}><Icon name="shirt" /></span><div><h1>Confecciones</h1><p>Del material planificado al producto terminado, con seguimiento por lote.</p></div></div>
      <ProductionArt />
      {canWrite && <button className={styles.primary} type="button" aria-expanded={creating} aria-controls="new-production" onClick={() => setCreating(value => !value)}>{creating ? "Cerrar formulario" : "+ Nueva confección"}</button>}
    </header>
    {error && <div className={styles.error} role="alert">{error} {!loading && <button type="button" onClick={() => { setError(""); load(); }}>Actualizar datos</button>}</div>}
    {notice && <div className={styles.notice} role="status">{notice}</div>}
    <section className={styles.metrics} aria-label="Resumen de confecciones" aria-busy={loading}>{metrics.map(metric => <article className={styles.metric} data-color={metric.color} key={metric.title}><span className={styles.metricIcon}><Icon name={metric.icon} /></span><div><h2>{metric.title}</h2><strong>{loading ? "—" : metric.value}</strong><p>{loading ? "Cargando datos…" : metric.detail}</p></div></article>)}</section>
    {creating && <section id="new-production" className={styles.formCard} aria-labelledby="new-production-title"><h2 id="new-production-title">Iniciar una nueva confección</h2><p>Selecciona la prenda y planifica los materiales del lote.</p><form onSubmit={create}><div className={styles.formGrid}>
      <label>Prenda / variante<select name="variant_id" required><option value="">Selecciona variante</option>{variants.map(variant => <option key={variant.id} value={variant.id}>{variant.name} · T{variant.size} · {variant.color}</option>)}</select></label>
      <label>Unidades a producir<input name="quantity" type="number" min="1" step="1" required /></label>
      <label>Tela planificada<select name="fabric_id" required><option value="">Selecciona tela</option>{fabrics.map(fabric => <option key={fabric.id} value={fabric.id}>{fabric.name} · {fabric.color}</option>)}</select></label>
      <label>Metros por prenda<input name="meters_per_unit" type="number" min="0.001" step="0.001" required /></label>
      <label className={styles.fullField}>Notas<textarea name="notes" /></label>
    </div><p>Si la variante ya tiene una ficha de consumo, se conserva. <Link href="/admin/telas">Gestionar telas y consumo →</Link></p><button disabled={busy} className={styles.primary}>{busy ? "Guardando…" : "Planificar confección"}</button></form></section>}
    <div className={styles.filters}>
      <div className={styles.tabs} role="group" aria-label="Filtrar por etapa">{FILTERS.map(item => { const count = inPeriod.filter(batch => matches(batch, item.key)).length; return item.optional && !count && filter !== item.key ? null : <button type="button" key={item.key} aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}><Icon name={item.icon} /><span>{item.label} ({loading ? "—" : count})</span></button>; })}</div>
      <ProductionPeriod value={period} onChange={setPeriod} />
    </div>
    <section className={styles.tableCard} aria-label="Listado de confecciones" aria-busy={loading}><div className={styles.tableWrap}><table className={styles.table}>
      <caption className={styles.srOnly}>Lotes de producción, etapa y avance. {rows.length} resultados.</caption>
      <thead><tr><th>Lote</th><th>Prenda</th><th>Unidades</th><th>Etapa</th><th>Estado</th><th>Responsable</th><th>Avance</th><th>Acciones</th></tr></thead>
      <tbody>{rows.map(batch => { const variant = variants.find(item => item.id === batch.variant_id); return <tr key={batch.id}>
        <td data-label="Lote"><span className={styles.code}>{batch.code}</span></td>
        <td data-label="Prenda"><div className={styles.product}><span className={styles.photo}>{variant?.image_url ? <Image src={variant.image_url} alt="" fill sizes="64px" unoptimized /> : <Icon name="shirt" />}</span><span>{variant?.name ?? `Variante ${batch.variant_id}`}<small>{variant ? `Talla ${variant.size} · ${variant.color}` : ""}</small></span></div></td>
        <td data-label="Unidades" className={styles.units}>{batch.quantity}</td>
        <td data-label="Etapa">{STAGES[batch.workflow_stage ?? ""] ?? "Flujo anterior"}</td>
        <td data-label="Estado"><span className={styles.status} data-status={batch.status}><Icon name={batch.status === "COMPLETED" ? "check" : batch.status === "PLANNED" ? "calendar" : "gear"} />{STATUS_LABELS[batch.status] ?? batch.status}</span></td>
        <td data-label="Responsable"><span className={styles.unassigned}>Sin asignar</span></td>
        <td data-label="Avance"><div className={styles.advance}><div className={styles.track} role="progressbar" aria-label={`Avance por etapas de ${batch.code}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress(batch)} data-status={batch.status}><span style={{ width: `${progress(batch)}%` }} /></div><span>{progress(batch)} %</span></div></td>
        <td data-label="Acciones"><button className={styles.view} type="button" aria-label={`Ver proceso de ${batch.code}`} disabled={detailLoading !== null || busy} onClick={() => detail(batch.id)}><Icon name="eye" />{detailLoading === batch.id ? "Cargando…" : "Ver proceso"}</button></td>
      </tr>; })}</tbody>
    </table></div>{loading && <p className={styles.empty} role="status">Cargando confecciones…</p>}{!loading && !rows.length && <div className={styles.empty}><Icon name="shirt" /><p>{batches.length ? "No hay confecciones para estos filtros." : "Aún no hay confecciones. Crea la primera para planificar materiales y unidades."}</p>{batches.length > 0 && <button type="button" className={styles.view} onClick={() => { setPeriod("all"); setFilter("all"); }}>Ver todas las confecciones</button>}</div>}</section>
    {selected && <section ref={detailPanel} tabIndex={-1} className={styles.detailCard} aria-labelledby="production-detail-title">
      <header className={styles.detailHeading}><div><span className={styles.code}>{selected.code}</span><h2 id="production-detail-title">Proceso de confección</h2><p>{STAGES[selected.workflow_stage ?? ""] ?? STATUS_LABELS[selected.status] ?? selected.status} · {selected.quantity} {selected.quantity === 1 ? "prenda" : "prendas"}</p></div><button type="button" className={styles.view} onClick={() => { detailRequest.current++; setSelected(null); setDetailLoading(null); }}>Cerrar detalle</button></header>
      <div className={styles.stageList} aria-label="Etapas del lote">{Object.entries(STAGES).map(([stage, label], index) => <div key={stage} data-current={selected.workflow_stage === stage} data-done={Object.keys(STAGES).indexOf(selected.workflow_stage ?? "") > index}><span>{Object.keys(STAGES).indexOf(selected.workflow_stage ?? "") > index ? "✓" : index + 1}</span><small>{label}</small></div>)}</div>
      <div className={styles.detailGrid}><div><h3>Materiales planificados</h3>{!selected.materials?.length && <p>0 materiales planificados.</p>}{selected.materials?.map(material => <div key={material.fabric_id} className={styles.material}><Icon name="fabric" /><div>{fabrics.find(fabric => fabric.id === material.fabric_id)?.name ?? `Tela ${material.fabric_id}`}<strong>{material.required_meters} m requeridos</strong></div></div>)}{selected.notes && <p className={styles.lotNote}>{selected.notes}</p>}</div><div><h3>Registro de corte</h3><dl className={styles.cutTotals}>{[["Neto", "net_meters"], ["Merma", "waste_meters"], ["Retazos", "remnant_meters"]].map(([label, field]) => <div key={field}><dt>{label}</dt><dd>{cuts.reduce((sum, cut) => sum + Number(cut[field as "net_meters" | "waste_meters" | "remnant_meters"]), 0).toFixed(2)} m</dd></div>)}</dl><p className={styles.assignmentNote}>Responsable: sin asignar.</p></div></div>
      {canWrite && !["COMPLETED", "CANCELLED"].includes(selected.status) && <div className={styles.operations}><label>Observación / motivo de cancelación<input value={note} onChange={event => setNote(event.target.value)} maxLength={500} /></label><div className={styles.actions}>
        {selected.workflow_stage === "NEGOTIATION" && <><Link className={styles.view} href="/admin/compras">Negociar y comprar tela</Link><button type="button" className={styles.primary} disabled={busy} onClick={() => action("advance")}>Confirmar material disponible</button></>}
        {["MATERIAL_READY", "CUTTING"].includes(selected.workflow_stage ?? "") && <Link href="/admin/corte" className={styles.primary}>Registrar corte</Link>}
        {["CUTTING", "SEWING", "PRINTING", "QUALITY"].includes(selected.workflow_stage ?? "") && <button type="button" className={styles.primary} disabled={busy} onClick={() => action("advance")}>Completar etapa y continuar →</button>}
        {selected.workflow_stage === "READY_TO_STOCK" && <button type="button" className={styles.primary} disabled={busy} onClick={() => action("complete")}>Ingresar prendas al almacén</button>}
        <button type="button" className={styles.danger} disabled={busy || note.trim().length < 3} onClick={() => action("cancel")}>Cancelar confección</button>
      </div></div>}
      <h3 className={styles.historyTitle}>Historial del lote</h3><div className={styles.timeline}>{events.length === 0 && <p>0 eventos registrados.</p>}{events.map(event => <article key={event.id}><span /><div><strong>{STAGES[event.stage] ?? event.stage}</strong><p>{event.note}</p><small>{new Date(event.created_at).toLocaleString("es-PE", { timeZone: "America/Lima" })} · Usuario #{event.actor_id}</small></div></article>)}</div>
    </section>}
  </div>;
}
