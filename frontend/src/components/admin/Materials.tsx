
"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import {
  errorMessage,
  money,
  type Fabric,
  type Roll,
} from "@/lib/operations";
import styles from "./Admin.module.css";
import panel from "./Cutting.module.css";
import layout from "./Materials.module.css";
import OwnerIcon from "./OwnerIcon";
import { useAdmin } from "./AdminSession";

const meterFormat = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const meters = (value: string | number) => meterFormat.format(Number(value)) + " m";
const colors: Record<string, string> = {
  rosa: "#ea8abb", rosado: "#ea8abb", lila: "#aa84d8", morado: "#a36bc7",
  azul: "#80a8dc", verde: "#91ba73", amarillo: "#f1cc62", blanco: "#ddd3e6",
};
const tabs = [
  ["rolls", "Rollos", "fabric"],
  ["fabric", "Nueva tela", "shirt"],
  ["roll", "Ingreso de rollo", "box"],
  ["consumption", "Consumo por variante", "scissors"],
] as const;
const PAGE_SIZE = 8;

async function loadPages<T>(path: string) {
  const result = await api.get<T[]>(path + "?page_size=100");
  const rows = [...result.data];
  for (let page = 2; page <= (result.meta.total_pages ?? 1); page++) {
    rows.push(...(await api.get<T[]>(path + "?page_size=100&page=" + page)).data);
  }
  return rows;
}






export type VariantOption = {
  id: number;
  name: string;
  sku: string;
  size: string;
  color: string;
  stock: number;
  price: string | null;
};




export default function Materials() {

  const [fabrics, setFabrics] = useState<Fabric[]>([]);
  const [rolls, setRolls] = useState<Roll[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("rolls");
  const canWrite = useAdmin().permissions.includes("inventory:write");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [availability, setAvailability] = useState("all");
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);






  async function load() {
    setLoading(true);
    setError("");
    try {
      const [a, b, c] = await Promise.all([
        loadPages<Fabric>("/fabrics"),
        loadPages<Roll>("/fabric-rolls"),
        api.get<VariantOption[]>("/operations/variants"),
      ]);

      setFabrics(a);
      setRolls(b);
      setVariants(c.data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }





  useEffect(() => {
    load();
  }, []);




  async function submit(
    e: FormEvent<HTMLFormElement>,
    kind: string
  ) {
    e.preventDefault();
    if (!canWrite || busy) return;

    setBusy(true);
    setError("");
    setNotice("");

    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form));





    try {

      if (kind === "fabric") {
        await api.post("/fabrics", f);
      }

      if (kind === "roll") {
        await api.post(`/fabrics/${f.fabric_id}/rolls`, {
          code: f.code,
          length_meters: f.length_meters,
          cost_per_meter: f.cost_per_meter || null,
        });
      }

      if (kind === "consumption") {
        await api.post("/consumption", {
          variant_id: Number(f.variant_id),
          fabric_id: Number(f.fabric_id),
          meters_per_unit: f.meters_per_unit,
        });
      }

      form.reset();

      setNotice("Registro guardado en PostgreSQL.");

      await load();





    } catch (e) {
      setError(errorMessage(e));



    } finally {
      setBusy(false);
    }
  }




  const fabricOptions = fabrics.map((f) => (
    <option key={f.id} value={f.id}>
      {f.code} · {f.name} {f.color}
    </option>
  ));






  const fabricsById = new Map(fabrics.map(fabric => [fabric.id, fabric]));
  const search = query.trim().toLocaleLowerCase("es-PE");
  const filtered = rolls.filter(roll => {
    const fabric = fabricsById.get(roll.fabric_id);
    const remaining = Number(roll.remaining_meters);
    if (availability === "available" && remaining <= 0) return false;
    if (availability === "empty" && remaining > 0) return false;
    if (availability === "remnant" && !roll.code.startsWith("RET-")) return false;
    return [roll.code, fabric?.name, fabric?.color].join(" ").toLocaleLowerCase("es-PE").includes(search);
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * PAGE_SIZE;
  const rows = filtered.slice(start, start + PAGE_SIZE);
  const hasCosts = rolls.some(roll => roll.cost_per_meter !== null);
  const metrics = [
    ["Rollos registrados", rolls.length, "layers", panel.purple],
    ["Metros disponibles", meters(rolls.reduce((sum, roll) => sum + Number(roll.remaining_meters), 0)), "box", panel.green],
    ["Metros originales", meters(rolls.reduce((sum, roll) => sum + Number(roll.length_meters), 0)), "box", panel.orange],
    ["Valor del saldo", hasCosts ? money(rolls.reduce((sum, roll) => sum + Number(roll.remaining_meters) * Number(roll.cost_per_meter ?? 0), 0)) : "—", "fabric", panel.blue],
  ] as const;

  return (
    <div className={panel.page}>
      <header className={panel.hero}>
        <nav className={panel.breadcrumb} aria-label="Ruta de materiales"><Link href="/admin">Panel de Gestión</Link><span aria-hidden="true">›</span><strong aria-current="page">Telas y rollos</strong></nav>
        <div className={panel.title}>
          <span className={panel.titleIcon}><OwnerIcon name="fabric" /></span>
          <div><h1>Telas y rollos</h1><p>Gestiona el stock de telas, registra rollos y controla su consumo por prenda.</p></div>
        </div>
        <div className={panel.rollArt} aria-hidden="true"><i /><i /><i /></div>
        <div className={panel.metrics}>
          {metrics.map(([label, value, icon, tone]) => <div className={panel.metric + " " + tone} key={label}>
            <span className={panel.metricIcon}><OwnerIcon name={icon} /></span>
            <div><span>{label}</span><strong>{loading || error && !rolls.length ? "—" : value}</strong></div>
          </div>)}
        </div>
      </header>

      {error && <div className={styles.error} role="alert">{error} {tab === "rolls" && <button className={panel.retry} type="button" onClick={() => void load()}>Reintentar</button>}</div>}
      {notice && <div className={styles.success} role="status">{notice}</div>}

      <div className={panel.toolbar}>
        <div className={panel.tabs} role="group" aria-label="Secciones de materiales">
          {tabs.filter(([key]) => key === "rolls" || canWrite).map(([key, label, icon]) => (
            <button key={key} type="button" disabled={busy} aria-pressed={tab === key} onClick={() => { setTab(key); setNotice(""); }}>
              <OwnerIcon name={icon} />{label}
            </button>
          ))}
        </div>
        {tab === "rolls" && <button type="button" aria-expanded={filtersOpen} aria-controls={filtersOpen ? "roll-filters" : undefined} onClick={() => setFiltersOpen(value => !value)}>
          <OwnerIcon name="search" />Filtros{search || availability !== "all" ? " •" : ""}<OwnerIcon name="chevron" />
        </button>}
      </div>

      {tab === "rolls" ? <>
        {filtersOpen && <div className={panel.filters} id="roll-filters">
          <label>Buscar rollo o tela<input type="search" value={query} placeholder="Código, tela o color" onChange={event => { setQuery(event.target.value); setPage(1); setOpened(null); }} /></label>
          <label>Disponibilidad<select value={availability} onChange={event => { setAvailability(event.target.value); setPage(1); setOpened(null); }}>
            <option value="all">Todos los rollos</option><option value="available">Disponibles</option><option value="empty">Agotados</option><option value="remnant">Retazos</option>
          </select></label>
        </div>}
        <section className={panel.panel} aria-label="Rollos de tela" aria-busy={loading}>
          <div className={panel.tableWrap}>
            <table className={panel.table + " " + layout.table}>
              <thead><tr><th scope="col">Rollo</th><th scope="col">Tela</th><th scope="col">Disponible</th><th scope="col">Original</th><th scope="col">Costo / m</th><th scope="col">Acciones</th></tr></thead>
              {(!rows.length || loading) && <tbody><tr><td className={panel.empty} colSpan={6}>{loading ? "Cargando rollos…" : error ? "Listado no disponible." : "No hay rollos que mostrar."}</td></tr></tbody>}
              {!loading && rows.map(roll => {
                const fabric = fabricsById.get(roll.fabric_id);
                const original = Number(roll.length_meters);
                const ratio = original > 0 ? Math.min(100, Math.max(0, Number(roll.remaining_meters) / original * 100)) : 0;
                return <tbody key={roll.id}>
                  <tr>
                    <td><span className={panel.code}>{roll.code}</span>{roll.code.startsWith("RET-") && <small className={layout.remnant}>Retazo</small>}</td>
                    <td><div className={panel.fabric}><span className={panel.swatch} style={{ backgroundColor: colors[fabric?.color?.trim().toLowerCase() ?? ""] ?? "#c79ee4" }} /><strong>{fabric?.name ?? `Tela #${roll.fabric_id}`}</strong></div></td>
                    <td><strong>{meters(roll.remaining_meters)}</strong><progress className={panel.progress} value={ratio} max={100} aria-label={`Saldo del rollo ${roll.code}`} /></td>
                    <td>{meters(roll.length_meters)}</td><td>{roll.cost_per_meter === null ? "—" : money(roll.cost_per_meter)}</td>
                    <td><button className={layout.detail} type="button" aria-label={`Ver detalles de ${roll.code}`} aria-expanded={opened === roll.id} onClick={() => setOpened(opened === roll.id ? null : roll.id)}>
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
                    </button></td>
                  </tr>
                  {opened === roll.id && <tr><td className={layout.detailRow} colSpan={6}>
                    <strong>{fabric?.name ?? roll.code}</strong><span>Color: {fabric?.color || "Sin especificar"}</span><span>Proveedor: {fabric?.supplier || "Sin especificar"}</span>
                    <span>Valor disponible: {roll.cost_per_meter === null ? "Sin costo informado" : money(Number(roll.cost_per_meter) * Number(roll.remaining_meters))}</span>
                  </td></tr>}
                </tbody>;
              })}
            </table>
          </div>
          {!loading && rows.length > 0 && <footer className={panel.pagination}>
            <span>Mostrando {start + 1}–{start + rows.length} de {filtered.length} rollos</span>
            {pageCount > 1 && <nav aria-label="Páginas de rollos">
              <button type="button" aria-label="Anterior" disabled={current === 1} onClick={() => setPage(current - 1)}>‹</button><span>{current} / {pageCount}</span>
              <button type="button" aria-label="Siguiente" disabled={current === pageCount} onClick={() => setPage(current + 1)}>›</button>
            </nav>}
          </footer>}
        </section>
      </> : (
        <section className={panel.panel}>
          <h2>{tabs.find(([key]) => key === tab)?.[1]}</h2>
          <form className={panel.form} key={tab} onSubmit={(e) => submit(e, tab)}>

            <div className={styles.formRow}>
              {tab === "fabric" ? (
                <>
                  <label>
                    Código
                    <input
                      name="code"
                      required
                      maxLength={40}
                    />
                  </label>

                  <label>
                    Nombre de tela
                    <input
                      name="name"
                      required
                      maxLength={150}
                    />
                  </label>

                  <label>
                    Color
                    <input
                      name="color"
                      maxLength={50}
                    />
                  </label>

                  <label>
                    Proveedor de referencia
                    <input
                      name="supplier"
                      maxLength={150}
                    />
                  </label>

                </>
              ) : (

                /* SELECCIONAR TELA EXISTENTE */

                <label>
                  Tela
                  <select name="fabric_id" required>
                    <option value="">
                      Selecciona una tela
                    </option>

                    {fabricOptions}
                  </select>
                </label>
              )}

              {tab === "roll" && (
                <>
                  <label>
                    Código de rollo
                    <input
                      name="code"
                      required
                      maxLength={60}
                    />
                  </label>

                  <label>
                    Metros recibidos
                    <input
                      name="length_meters"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                    />
                  </label>

                  <label>
                    Costo por metro (opcional)
                    <input
                      name="cost_per_meter"
                      type="number"
                      min="0"
                      step="0.01"
                    />
                  </label>
                </>
              )}

              {tab === "consumption" && (
                <>
                  <label>
                    Variante
                    <select name="variant_id" required>
                      <option value="">
                        Selecciona la prenda
                      </option>

                      {variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} · T{v.size} · {v.color}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Metros por unidad
                    <input
                      name="meters_per_unit"
                      type="number"
                      min="0.001"
                      step="0.001"
                      required
                    />
                  </label>
                </>
              )}
            </div>
            <button
              className={panel.primary}
              disabled={busy}
            >
              {busy ? "Guardando…" : "Guardar"}
            </button>

          </form>
        </section>
      )}
    </div>
  );
}
