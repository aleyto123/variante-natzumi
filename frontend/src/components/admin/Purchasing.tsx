"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { errorMessage, money, type Fabric, type Batch, type Supplier, type Quote } from "@/lib/operations";
import { useAdmin } from "./AdminSession";
import PurchasingArt, { PurchasingIcon as Icon } from "./PurchasingArt";
import styles from "./Purchasing.module.css";

type Tab = "quotes" | "quote" | "suppliers" | "supplier";
const TABS: [Tab, string][] = [["quotes", "Cotizaciones y compras"], ["quote", "Nueva cotización"], ["suppliers", "Proveedores"], ["supplier", "Nuevo proveedor"]];
const STATUS: Record<string, string> = { OPEN: "En negociación", PURCHASED: "Comprada", RECEIVED: "Recibida", CANCELLED: "Cancelada" };

export default function Purchasing() {
  const canWrite = useAdmin().permissions.includes("purchasing:write");
  const [suppliers, setSuppliers] = useState<(Supplier & { is_active?: boolean })[]>([]), [quotes, setQuotes] = useState<Quote[]>([]), [batches, setBatches] = useState<Batch[]>([]), [fabrics, setFabrics] = useState<Fabric[]>([]);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false), [tab, setTab] = useState<Tab>("quotes"), [loading, setLoading] = useState(true);
  const [quoteBatch, setQuoteBatch] = useState("");
  const [materials, setMaterials] = useState<{ batch: string; ids: number[] } | null>(null);
  async function load() {
    setLoading(true);
    try {
      const [s, q, b, f] = await Promise.all([api.get<Supplier[]>("/suppliers"), api.get<Quote[]>("/fabric-quotes"), api.get<Batch[]>("/production-orders?page_size=100"), api.get<Fabric[]>("/fabrics?page_size=100")]);
      setSuppliers(s.data); setQuotes(q.data); setBatches(b.data); setFabrics(f.data);
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!quoteBatch) return;
    const controller = new AbortController();
    api.get<Batch>(`/production-orders/${quoteBatch}`, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setMaterials({ batch: quoteBatch, ids: data.materials?.map(material => material.fabric_id) ?? [] });
    }).catch(cause => {
      if (controller.signal.aborted) return;
      setMaterials({ batch: quoteBatch, ids: [] });
      setError(errorMessage(cause));
    });
    return () => controller.abort();
  }, [quoteBatch]);
  function changeTab(next: Tab) {
    if (next === tab) return;
    setTab(next);
    setError("");
    setNotice("");
    setQuoteBatch("");
    setMaterials(null);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || busy) return;
    const form = event.currentTarget, fields = Object.fromEntries(new FormData(form)), supplierForm = tab === "supplier";
    setBusy(true); setError(""); setNotice("");
    try {
      await api.post(supplierForm ? "/suppliers" : "/fabric-quotes", supplierForm ? fields : { ...fields, production_order_id: Number(fields.production_order_id), supplier_id: Number(fields.supplier_id), fabric_id: Number(fields.fabric_id) });
      form.reset(); setQuoteBatch(""); setMaterials(null); setTab(supplierForm ? "suppliers" : "quotes"); setNotice(supplierForm ? "Proveedor guardado." : "Cotización guardada."); await load();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function act(id: number, action: string) {
    if (!canWrite || busy) return;
    setBusy(true); setError(""); setNotice("");
    try { await api.post(`/fabric-quotes/${id}/${action}`); setNotice(action === "receive" ? "Compra recibida: el rollo ya figura en almacén de telas." : "Estado actualizado."); await load(); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  const negotiating = batches.filter(batch => batch.workflow_stage === "NEGOTIATION" && !["CANCELLED", "COMPLETED"].includes(batch.status));
  const materialsLoading = Boolean(quoteBatch) && materials?.batch !== quoteBatch;
  const plannedOptions = materials?.batch === quoteBatch ? fabrics.filter(fabric => materials.ids.includes(fabric.id)) : [];
  return <div className={styles.page} data-view={tab}>
    <div className={styles.top}>
      <header className={styles.heading}><span className={styles.headingIcon}><Icon name={tab === "quotes" ? "box" : tab === "quote" ? "notes" : "store"} /></span><div><h1>Proveedores y compras</h1><p>Compara cotizaciones por confección. Comprar y recibir son operaciones distintas.</p></div></header>
      {(tab === "quotes" || tab === "quote") && <PurchasingArt fabric={tab === "quotes"} />}
      <div className={styles.tabs} role="group" aria-label="Secciones de proveedores y compras">{TABS.filter(([key]) => canWrite || ["quotes", "suppliers"].includes(key)).map(([key, label]) => <button type="button" key={key} aria-pressed={tab === key} disabled={busy} onClick={() => changeTab(key)}>{label}</button>)}</div>
    </div>
    {error && <div className={styles.error} role="alert">{error}</div>}{notice && <div className={styles.notice} role="status">{notice}</div>}
    {(tab === "quote" || tab === "supplier") && canWrite && <section className={styles.formCard} aria-labelledby="purchasing-form-title">
      <header className={styles.formHeading}><span><Icon name={tab === "supplier" ? "userAdd" : "folder"} /></span><div><h2 id="purchasing-form-title">{tab === "supplier" ? "Nuevo proveedor" : "Nueva cotización"}</h2>{tab === "supplier" && <p>Registra un nuevo proveedor en el sistema.</p>}</div></header>
      <form key={tab} onSubmit={submit} className={tab === "supplier" ? styles.supplierForm : undefined}>
        <div className={styles.formGrid}>{tab === "supplier" ? <>
          <label><span>Nombre / razón social <b aria-hidden="true">*</b></span><input name="name" required minLength={2} maxLength={150} placeholder="Ej. Textiles Aurora" autoComplete="organization" disabled={busy} /></label>
          <label><span>Celular (opcional)</span><span className={styles.phoneInput}><Icon name="phone" /><input name="phone" type="tel" maxLength={40} placeholder="Ej. 987 654 321" autoComplete="tel" disabled={busy} /></span></label>
          <label className={styles.fullField}><span>Condiciones / observaciones</span><textarea name="notes" maxLength={1000} placeholder="Ej. Horario de atención, forma de pago, notas, etc." disabled={busy} /></label>
        </> : <>
          <label><span><Icon name="shirt" />Confección</span><select name="production_order_id" required value={quoteBatch} onChange={event => { setQuoteBatch(event.target.value); setMaterials(null); setError(""); }} disabled={busy || loading}><option value="">Selecciona un lote</option>{negotiating.map(batch => <option value={batch.id} key={batch.id}>{batch.code}</option>)}</select></label>
          <label><span><Icon name="users" />Proveedor</span><select name="supplier_id" required disabled={busy || loading}><option value="">Selecciona proveedor</option>{suppliers.filter(supplier => supplier.is_active !== false).map(supplier => <option value={supplier.id} key={supplier.id}>{supplier.name}</option>)}</select></label>
          <label><span><Icon name="fabric" />Tela</span><select key={quoteBatch} name="fabric_id" required disabled={busy || !quoteBatch || materialsLoading || !plannedOptions.length}><option value="">{materialsLoading ? "Cargando telas…" : !quoteBatch ? "Primero selecciona un lote" : plannedOptions.length ? "Selecciona tela planificada" : "Este lote no tiene telas planificadas"}</option>{plannedOptions.map(fabric => <option value={fabric.id} key={fabric.id}>{fabric.name} · {fabric.color}</option>)}</select></label>
          <label><span><Icon name="ruler" />Metros</span><input name="meters" type="number" step="0.01" min="0.01" required disabled={busy} /></label>
          <label><span><Icon name="money" />Precio por metro (S/)</span><input name="price_per_meter" type="number" step="0.01" min="0.01" required disabled={busy} /></label>
          <label><span><Icon name="notes" />Condiciones / observaciones</span><textarea name="notes" maxLength={1000} disabled={busy} /></label>
        </>}</div>
        {tab === "supplier" && <PurchasingArt inline />}
        <button type="submit" className={styles.save} disabled={busy || loading || (tab === "quote" && (!quoteBatch || materialsLoading || !plannedOptions.length))}><Icon name="save" />{busy ? "Guardando…" : "Guardar"}</button>
      </form>
    </section>}
    {tab === "suppliers" && <section className={styles.supplierGrid} aria-label="Lista de proveedores" aria-busy={loading}>
      {loading && <p className={styles.empty} role="status">Cargando proveedores…</p>}
      {!loading && !error && suppliers.length === 0 && <p className={styles.empty}>Aún no hay proveedores registrados.</p>}
      {suppliers.map(supplier => {
        const active = supplier.is_active !== false;
        const isDemo = supplier.notes?.startsWith("[DEMO PURCHASING V1]");
        const notes = isDemo ? supplier.notes.slice("[DEMO PURCHASING V1]".length).trim() : supplier.notes;
        return <article className={styles.supplierCard} key={supplier.id}>
          <header className={styles.supplierHeading}>
            <span className={styles.supplierIcon}><Icon name="store" /></span>
            <h2>{supplier.name}</h2>
            <span className={styles.supplierStatus} data-active={active}>{active ? "Activo" : "Inactivo"}</span>
          </header>
          <div className={styles.supplierInfo}>
            <p><Icon name="phone" /><span>{supplier.phone || "Sin celular registrado"}</span></p>
            {notes && <p><Icon name="notes" /><span>{notes}</span></p>}
          </div>
          {isDemo && <footer className={styles.supplierFoot}><span>Demostración</span></footer>}
        </article>;
      })}
    </section>}
    {tab === "quotes" && <section className={styles.tableCard} aria-label="Cotizaciones y compras" aria-busy={loading}><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Lote / proveedor</th><th>Tela / metros</th><th>Costo</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{quotes.map(quote => <tr key={quote.id}>
      <td data-label="Lote / proveedor"><strong>{batches.find(batch => batch.id === quote.production_order_id)?.code ?? `Lote #${quote.production_order_id}`}</strong><span>{suppliers.find(supplier => supplier.id === quote.supplier_id)?.name ?? `Proveedor #${quote.supplier_id}`}</span></td>
      <td data-label="Tela / metros"><span>{fabrics.find(fabric => fabric.id === quote.fabric_id)?.name ?? `Tela #${quote.fabric_id}`}</span><span>{Number(quote.meters).toFixed(2)} m</span></td>
      <td data-label="Costo"><span>{money(quote.price_per_meter)} / m</span><strong className={styles.total}>{money(Number(quote.meters) * Number(quote.price_per_meter))}</strong></td>
      <td data-label="Estado"><span className={styles.status} data-status={quote.status}>{STATUS[quote.status] ?? quote.status}</span></td>
      <td data-label="Acciones"><div className={styles.actions}>{canWrite && quote.status === "OPEN" && <button type="button" className={styles.primary} disabled={busy} onClick={() => act(quote.id, "purchase")}><Icon name="cart" />Registrar compra</button>}{canWrite && quote.status === "PURCHASED" && <button type="button" className={styles.primary} disabled={busy} onClick={() => act(quote.id, "receive")}><Icon name="truck" />Recibir tela</button>}{canWrite && ["OPEN", "PURCHASED"].includes(quote.status) && <button type="button" className={styles.cancel} disabled={busy} onClick={() => act(quote.id, "cancel")}><Icon name="close" />Cancelar</button>}{(!canWrite || ["RECEIVED", "CANCELLED"].includes(quote.status)) && <span className={styles.muted}>{quote.status === "RECEIVED" ? "Ingreso registrado" : quote.status === "CANCELLED" ? "Cotización cerrada" : "Solo consulta"}</span>}</div></td>
    </tr>)}</tbody></table></div>{loading && <p className={styles.empty} role="status">Cargando cotizaciones…</p>}{!loading && !error && quotes.length === 0 && <p className={styles.empty}>Aún no hay cotizaciones. Selecciona una confección y un proveedor para cotizar.</p>}</section>}
  </div>;
}
