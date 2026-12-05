"use client";

import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { errorMessage, type Batch, type Roll, type Fabric, type Cut } from "@/lib/operations";
import { useAdmin } from "./AdminSession";
import OwnerIcon from "./OwnerIcon";
import admin from "./Admin.module.css";
import styles from "./Cutting.module.css";

const meterFormat = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const meters = (value: string | number) => `${meterFormat.format(Number(value))} m`;
const PAGE_SIZE = 8;
const fabricColors: Record<string, string> = {
  rosa: "#eb85b5", rosado: "#eb85b5", lila: "#aa80dd", morado: "#9862c6",
  azul: "#80a7df", verde: "#8ab66d", amarillo: "#ebc453", blanco: "#e9dfed",
};

export default function Cutting() {
  const canWrite = useAdmin().permissions.includes("production:write");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [rolls, setRolls] = useState<Roll[]>([]);
  const [fabrics, setFabrics] = useState<Fabric[]>([]);
  const [cuts, setCuts] = useState<Cut[]>([]);
  const [view, setView] = useState<"history" | "register">("history");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [wasteOnly, setWasteOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [batch, setBatch] = useState("");
  const [rollId, setRollId] = useState("");
  const [net, setNet] = useState("");
  const [waste, setWaste] = useState("0");
  const [remnant, setRemnant] = useState("0");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const filtersId = useId();

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [production, stock, materials, history] = await Promise.all([
        api.get<Batch[]>("/production-orders?page_size=100"),
        api.get<Roll[]>("/fabric-rolls?page_size=100"),
        api.get<Fabric[]>("/fabrics?page_size=100"),
        api.get<Cut[]>("/fabric-cuts"),
      ]);
      setBatches(production.data);
      setRolls(stock.data);
      setFabrics(materials.data);
      setCuts(history.data);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const batchesById = new Map(batches.map(item => [item.id, item]));
  const rollsById = new Map(rolls.map(item => [item.id, item]));
  const fabricsById = new Map(fabrics.map(item => [item.id, item]));
  const roll = rollsById.get(Number(rollId));
  const total = (Math.round(Number(net) * 100) + Math.round(Number(waste) * 100) + Math.round(Number(remnant) * 100)) / 100;
  const availableBatches = batches.filter(item => ["MATERIAL_READY", "CUTTING"].includes(item.workflow_stage ?? "") && item.status !== "CANCELLED");
  const availableRolls = rolls.filter(item => Number(item.remaining_meters) > 0);
  const query = search.trim().toLocaleLowerCase("es-PE");
  const history = cuts.map(cut => {
    const order = batchesById.get(cut.production_order_id);
    const source = rollsById.get(cut.roll_id);
    const fabric = source && fabricsById.get(source.fabric_id);
    return { cut, order, source, fabric };
  }).filter(({ cut, order, source, fabric }) =>
    (!wasteOnly || Number(cut.waste_meters) > 0) &&
    [order?.code, source?.code, fabric?.name, cut.production_order_id, cut.roll_id].join(" ").toLocaleLowerCase("es-PE").includes(query)
  );
  const pages = Math.max(1, Math.ceil(history.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const first = (current - 1) * PAGE_SIZE;
  const rows = history.slice(first, first + PAGE_SIZE);
  const metrics = [
    { label: "Cortes registrados", value: cuts.length, icon: "scissors", tone: styles.purple },
    { label: "Metros netos", value: meters(cuts.reduce((sum, cut) => sum + Number(cut.net_meters), 0)), icon: "fabric", tone: styles.green },
    { label: "Merma descartada", value: meters(cuts.reduce((sum, cut) => sum + Number(cut.waste_meters), 0)), icon: "box", tone: styles.orange },
    { label: "Retazo recuperable", value: meters(cuts.reduce((sum, cut) => sum + Number(cut.remnant_meters), 0)), icon: "layers", tone: styles.blue },
  ];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || busy || !batch || !roll || total > Number(roll.remaining_meters)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.post("/fabric-cuts", {
        production_order_id: Number(batch),
        roll_id: roll.id,
        net_meters: net,
        waste_meters: waste,
        remnant_meters: remnant,
      });
      setNet("");
      setWaste("0");
      setRemnant("0");
      setNotice("Corte registrado. La merma y los retazos quedaron trazados.");
      setPage(1);
      setView("history");
      await load();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return <div className={styles.page}>
    <header className={styles.hero}>
      <nav className={styles.breadcrumb} aria-label="Ruta de corte">
        <Link href="/admin">Panel de Gestión</Link><span aria-hidden="true">›</span><strong aria-current="page">Corte y mermas</strong>
      </nav>
      <div className={styles.title}>
        <span className={styles.titleIcon}><OwnerIcon name="scissors" /></span>
        <div><h1>Corte y mermas</h1><p>Registra el consumo de tela, la merma y los retazos recuperables.</p></div>
      </div>
      <div className={styles.rollArt} aria-hidden="true"><i /><i /><i /></div>
      <div className={styles.metrics} aria-label="Resumen de los cortes del historial">
        {metrics.map(metric => <div key={metric.label} className={`${styles.metric} ${metric.tone}`}>
          <span className={styles.metricIcon}><OwnerIcon name={metric.icon} /></span>
          <div><span>{metric.label}</span><strong>{loading || error && cuts.length === 0 ? "—" : metric.value}</strong></div>
        </div>)}
      </div>
    </header>

    <div className={styles.toolbar}>
      <div className={styles.tabs} role="group" aria-label="Vista de corte">
        <button type="button" aria-pressed={view === "history"} onClick={() => setView("history")}><OwnerIcon name="fabric" />Cortes registrados</button>
        {canWrite && <button type="button" aria-pressed={view === "register"} onClick={() => { setView("register"); setNotice(""); }}><OwnerIcon name="scissors" />Registrar corte</button>}
        <Link href="/admin/telas"><OwnerIcon name="layers" />Telas y rollos</Link>
      </div>
      {view === "history" && <button type="button" aria-expanded={filtersOpen} aria-controls={filtersOpen ? filtersId : undefined} onClick={() => setFiltersOpen(open => !open)}>
        <OwnerIcon name="search" />Filtros{query || wasteOnly ? " •" : ""}<OwnerIcon name="chevron" />
      </button>}
    </div>

    {error && <div className={admin.error} role="alert">{error}{view === "history" && <button className={styles.retry} onClick={() => void load()}>Reintentar</button>}</div>}
    {notice && <div className={admin.success} role="status">{notice}</div>}

    {view === "register" ? <section className={styles.panel} aria-labelledby="register-cut">
      <h2 id="register-cut">Registrar corte</h2>
      <form className={styles.form} onSubmit={submit}>
        <div className={styles.fields}>
          <label>Lote de confección<select value={batch} onChange={event => setBatch(event.target.value)} required>
            <option value="">Selecciona lote</option>
            {availableBatches.map(item => <option key={item.id} value={item.id}>{item.code} · {item.quantity} prendas</option>)}
          </select></label>
          <label>Rollo de tela<select value={rollId} onChange={event => setRollId(event.target.value)} required>
            <option value="">Selecciona rollo</option>
            {availableRolls.map(item => <option key={item.id} value={item.id}>{item.code} · {fabricsById.get(item.fabric_id)?.name ?? "Tela"} · {meters(item.remaining_meters)}</option>)}
          </select></label>
        </div>
        {!loading && !availableBatches.length && <p>No hay lotes listos para corte.</p>}
        {roll && <div className={styles.total}><span>Disponible en {roll.code}</span><strong>{meters(roll.remaining_meters)}</strong></div>}
        <div className={styles.amounts}>
          <label>Metros netos para prendas<input value={net} onChange={event => setNet(event.target.value)} type="number" min="0.01" step="0.01" required /></label>
          <label>Merma descartada (m)<input value={waste} onChange={event => setWaste(event.target.value)} type="number" min="0" step="0.01" required /></label>
          <label>Retazo recuperable (m)<input value={remnant} onChange={event => setRemnant(event.target.value)} type="number" min="0" step="0.01" required /></label>
        </div>
        <div className={styles.total}><span>Total cortado</span><strong>{meters(total)}</strong></div>
        {roll && total > Number(roll.remaining_meters) && <p role="alert">El total supera los metros disponibles del rollo.</p>}
        <p>El retazo recuperable se registra como un nuevo rollo RET.</p>
        <button type="submit" className={styles.primary} disabled={busy || loading || !batch || !roll || total > Number(roll.remaining_meters)}>{busy ? "Registrando…" : "Registrar corte"}</button>
      </form>
    </section> : <>
      {filtersOpen && <div id={filtersId} className={styles.filters}>
        <label>Buscar lote, rollo o tela<input type="search" value={search} placeholder="Nombre o código" onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
        <label className={styles.checkbox}><input type="checkbox" checked={wasteOnly} onChange={event => { setWasteOnly(event.target.checked); setPage(1); }} />Solo cortes con merma</label>
      </div>}
      <section className={styles.panel} aria-label="Historial de cortes" aria-busy={loading}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th scope="col">Lote</th><th scope="col">Tela / rollo</th><th scope="col">Neto</th><th scope="col">Merma</th><th scope="col">Retazo</th><th scope="col">Total cortado</th></tr></thead>
            <tbody>
              {loading && <tr><td colSpan={6} className={styles.empty}>Cargando cortes…</td></tr>}
              {!loading && !rows.length && <tr><td colSpan={6} className={styles.empty}>{error ? "Historial no disponible." : "No hay cortes que mostrar."}</td></tr>}
              {!loading && rows.map(({ cut, order, source, fabric }) => {
                const used = Number(cut.net_meters) + Number(cut.waste_meters) + Number(cut.remnant_meters);
                const yieldPercent = used ? Math.round(Number(cut.net_meters) / used * 100) : 0;
                return <tr key={cut.id}>
                  <td><span className={styles.code}>{order?.code ?? `Lote #${cut.production_order_id}`}</span></td>
                  <td><div className={styles.fabric}>
                    <span className={styles.swatch} style={{ backgroundColor: fabricColors[fabric?.color?.trim().toLowerCase() ?? ""] ?? "#c99be4" }} />
                    <div><strong>{fabric?.name ?? "Tela"}</strong><small>{source?.code ?? `Rollo #${cut.roll_id}`}</small></div>
                  </div></td>
                  <td><strong>{meters(cut.net_meters)}</strong><progress className={styles.progress} value={yieldPercent} max={100} aria-label="Proporción de metros netos" /></td>
                  <td><span className={Number(cut.waste_meters) > 0 ? styles.waste : undefined}>{meters(cut.waste_meters)}</span></td>
                  <td>{meters(cut.remnant_meters)}</td><td><strong>{meters(used)}</strong></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        {!loading && rows.length > 0 && <footer className={styles.pagination}>
          <span>Mostrando {first + 1}–{first + rows.length} de {history.length} cortes</span>
          {pages > 1 && <nav aria-label="Páginas de cortes">
            <button type="button" aria-label="Anterior" disabled={current <= 1} onClick={() => setPage(current - 1)}>‹</button>
            <span>{current} / {pages}</span>
            <button type="button" aria-label="Siguiente" disabled={current >= pages} onClick={() => setPage(current + 1)}>›</button>
          </nav>}
        </footer>}
      </section>
    </>}
  </div>;
}
