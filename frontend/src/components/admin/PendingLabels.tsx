"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { api, ApiClientError } from "@/lib/api";
import { errorMessage } from "@/lib/operations";
import type { Variant } from "@/types";
import admin from "./Admin.module.css";
import styles from "./BarcodeLabels.module.css";
import BarcodeGraphic from "./BarcodeGraphic";
import OwnerIcon from "./OwnerIcon";

type Pending = Variant & { name: string };

export function LabelIcon({ name }: { name: "print" | "refresh" | "check" }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "print" && <path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zm11-3h1" />}
    {name === "refresh" && <path d="M21 3v6h-6M3 21v-6h6M20.5 9A9 9 0 0 0 5 6m-1.5 9A9 9 0 0 0 19 18" />}
    {name === "check" && <path d="m5 12 4 4L19 6" />}
  </svg>;
}

export default function PendingLabels({ onPrint, productImages }: {
  onPrint: (items: { name: string; variant: Variant }[]) => void;
  productImages: Record<number, string>;
}) {
  const [rows, setRows] = useState<Pending[]>([]);
  const [selection, setSelection] = useState<number[]>([]);
  const [query, setQuery] = useState({ page: 1, revision: 0 });
  const [total, setTotal] = useState<number | null>(null);
  const [totalCodes, setTotalCodes] = useState<number | null>(null);
  const [pages, setPages] = useState(1);
  const [copies, setCopies] = useState(1);
  const [printedIds, setPrintedIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const selectAll = useRef<HTMLInputElement>(null);
  const allSelected = rows.length > 0 && selection.length === rows.length;

  useEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = selection.length > 0 && !allSelected;
  }, [selection.length, allSelected]);

  useEffect(() => {
    let current = true;
    setBusy(true);
    setError("");
    api.get<Pending[]>(`/labels/pending?page=${query.page}`, { cache: "no-store" }).then(({ data, meta }) => {
      if (!current) return;
      setRows(data);
      setSelection(data.map(item => item.id));
      setTotal(meta.total_items ?? 0);
      setTotalCodes(typeof meta.total_codes === "number" ? meta.total_codes : null);
      setPages(meta.total_pages ?? 1);
    }).catch(cause => {
      if (!current) return;
      setRows([]);
      setSelection([]);
      setTotal(null);
      setTotalCodes(null);
      setError(cause instanceof ApiClientError && cause.status === 403
        ? "Esta cuenta no tiene acceso a la impresión de etiquetas. Ingresa con la cuenta del dueño."
        : errorMessage(cause));
    })
      .finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, [query]);

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) setQuery(previous => ({ ...previous, revision: previous.revision + 1 }));
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const count = selection.length * copies;

  function print() {
    const selected = rows.filter(item => selection.includes(item.id));
    setPrintedIds(selected.map(item => item.id));
    onPrint(selected.flatMap(variant => Array.from({ length: copies }, () => ({
      name: variant.name, variant,
    }))));
  }

  async function confirmPrinted() {
    setBusy(true);
    setError("");
    try {
      await api.post("/labels/printed", { variant_ids: printedIds });
      setPrintedIds([]);
      setQuery(previous => ({ page: 1, revision: previous.revision + 1 }));
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  const previewCode = rows[0]?.barcode ?? "NMV:1";

  return <div className={styles.queueLayout}>
    <section className={styles.panel} aria-labelledby="pending-labels-title" aria-busy={busy}>
      <header className={styles.sectionHeading}>
        <span className={styles.iconTile}><OwnerIcon name="layers" /></span>
        <h2 id="pending-labels-title">Códigos de barras · {totalCodes ?? "—"}</h2>
      </header>
      <div className={styles.queueTools}>
        <strong className={styles.pendingCount}><LabelIcon name="print" /> Pendientes de imprimir: {total ?? "—"}</strong>
        <span className={styles.selectionCount}><LabelIcon name="check" /> Seleccionados: {total === null ? "—" : selection.length}</span>
        <button type="button" className={styles.outline} disabled={busy}
          onClick={() => setQuery(previous => ({ ...previous, revision: previous.revision + 1 }))}>
          <LabelIcon name="refresh" /> Actualizar códigos
        </button>
      </div>
      {error && <p className={admin.error} role="alert">{error}</p>}
      {rows.length === 0 && !error && <p className={styles.queueEmpty} role="status">
        {busy ? "Cargando códigos de barras…" : "No hay etiquetas pendientes de imprimir."}
      </p>}
      {rows.length > 0 && <>
        <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Lista de etiquetas pendientes">
          <table className={styles.table}>
            <thead><tr>
              <th scope="col"><input ref={selectAll} type="checkbox" aria-label="Seleccionar todos los códigos de esta página"
                checked={allSelected} disabled={busy} onChange={event => setSelection(event.target.checked ? rows.map(item => item.id) : [])} /></th>
              <th scope="col">Prenda</th><th scope="col">Talla</th><th scope="col">Color</th><th scope="col">Código</th>
            </tr></thead>
            <tbody>{rows.map(item => <tr key={item.id}>
              <td><input type="checkbox" aria-label={`Imprimir ${item.name}, talla ${item.size}, ${item.color}`}
                checked={selection.includes(item.id)} disabled={busy} onChange={event => {
                  const checked = event.target.checked;
                  setSelection(previous => checked ? [...previous, item.id] : previous.filter(id => id !== item.id));
                }} /></td>
              <td><div className={styles.garment}>
                <span className={styles.photo}>{productImages[item.product_id]
                  ? <Image src={productImages[item.product_id]} alt="" width={50} height={46} unoptimized />
                  : <OwnerIcon name="shirt" />}</span>
                <span>{item.name}</span>
              </div></td>
              <td>{item.size}</td><td>{item.color}</td>
              <td><div className={styles.barcodeCell}><strong>{item.barcode}</strong><BarcodeGraphic value={item.barcode} /></div></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className={styles.printTools}>
          <label className={styles.copyCount}>
            <span className={styles.iconTile}><OwnerIcon name="copy" /></span>
            Copias por código
            <input type="number" min={1} max={100} step={1} value={copies} disabled={busy} onChange={event => {
              const value = event.target.valueAsNumber;
              setCopies(Number.isInteger(value) ? Math.max(1, Math.min(100, value)) : 1);
            }} />
          </label>
          <button type="button" className={styles.primary} disabled={busy || count === 0 || count > 100} onClick={print}>
            <LabelIcon name="print" /> Imprimir pendientes ({count})
          </button>
        </div>
        {count > 100 && <p className={admin.error} role="alert">Selecciona hasta 100 etiquetas por impresión. Puedes imprimir las siguientes en otro lote.</p>}
        {pages > 1 && <div className={styles.pagination}>
          <button type="button" className={styles.outline} disabled={busy || query.page === 1} onClick={() => setQuery({ ...query, page: query.page - 1 })}>Anterior</button>
          <span>Página {query.page} de {pages}</span>
          <button type="button" className={styles.outline} disabled={busy || query.page === pages} onClick={() => setQuery({ ...query, page: query.page + 1 })}>Siguiente</button>
        </div>}
      </>}
      {printedIds.length > 0 && <div className={styles.confirmPrint}>
        <p>Confirma cuando hayas recibido las etiquetas. Si cancelaste la impresión, puedes volver a imprimir el lote.</p>
        <button type="button" className={styles.primary} disabled={busy} onClick={() => void confirmPrinted()}>
          <LabelIcon name="check" /> Confirmar impresión realizada ({printedIds.length})
        </button>
      </div>}
    </section>
    <aside className={`${styles.panel} ${styles.guide}`} aria-labelledby="label-guide-title">
      <div className={styles.guideArt} aria-hidden="true">
        <span className={styles.rays}><i /><i /><i /></span>
        <span className={styles.sticker}><BarcodeGraphic value={previewCode} /><strong>{previewCode}</strong></span>
      </div>
      <h2 id="label-guide-title">{rows.length ? "Etiquetas listas para imprimir" : "Impresión de etiquetas"}</h2>
      <p>Genera e imprime los códigos de barras de tus prendas en lote.</p>
      <ul>
        <li><LabelIcon name="check" /> Por prenda, talla y color</li>
        <li><LabelIcon name="check" /> Varias copias por código</li>
        <li><LabelIcon name="check" /> Confirmación después de imprimir</li>
      </ul>
    </aside>
  </div>;
}
