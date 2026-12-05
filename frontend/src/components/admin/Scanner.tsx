"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { api } from "@/lib/api";
import { errorMessage, money, STAGES } from "@/lib/operations";
import { ScannerStatus, useScanner } from "./ScannerConnection";
import CameraBarcodeReader from "./CameraBarcodeReader";
import OwnerIcon from "./OwnerIcon";
import styles from "./Scanner.module.css";

type Result = {
  type: string;
  code?: string;
  name?: string;
  sku?: string;
  barcode?: string;
  image_url?: string | null;
  size?: string;
  color?: string;
  stock?: number;
  price?: string | number | null;
  quantity?: number;
  workflow_stage?: string;
  status?: string;
};

const batchStatuses: Record<string, string> = {
  PLANNED: "Planificado", IN_PROGRESS: "En producción", COMPLETED: "Completado", CANCELLED: "Cancelado",
};

function ScanResult({ result, source }: { result: Result; source: string }) {
  const isBatch = result.type === "production";
  const fields = isBatch ? [
    { label: "Código de lote", value: result.code, icon: "scan" },
    { label: "Unidades", value: result.quantity, icon: "layers" },
    { label: "Etapa", value: STAGES[result.workflow_stage ?? ""], icon: "factory" },
    { label: "Estado", value: batchStatuses[result.status ?? ""] ?? result.status, icon: "chart" },
  ] : [
    { label: "Código (SKU)", value: result.sku ?? result.barcode, icon: "scan" },
    { label: "Talla", value: result.size, icon: "shirt" },
    { label: "Color", value: result.color, icon: "tag" },
    { label: "En almacén", value: result.stock == null ? undefined : `${result.stock} ${result.stock === 1 ? "unidad" : "unidades"}`, icon: "layers" },
    { label: "Precio", value: result.price == null ? "Sin precio publicado" : money(result.price), icon: "bag" },
  ];

  return <section className={`${styles.panel} ${styles.result}`} aria-labelledby="scan-result">
    <header className={styles.panelHeading}>
      <span className={styles.panelIcon}><OwnerIcon name="box" /></span>
      <h2 id="scan-result">Resultado del escaneo</h2>
      <span className={styles.foundBadge}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="8" fill="currentColor" /><path d="m4.5 8 2.3 2.3 4.7-4.7" stroke="white" strokeWidth="1.35" fill="none" />
      </svg>{isBatch ? "Lote encontrado" : "Producto encontrado"}</span>
    </header>
    <div className={styles.resultBody}>
      <span className={styles.resultPhoto}>
        {result.image_url && !isBatch ? <Image src={result.image_url} alt="" width={156} height={120} unoptimized />
          : <OwnerIcon name={isBatch ? "layers" : "shirt"} />}
      </span>
      <div className={styles.resultContent}>
        <h3>{result.name ?? result.code}</h3>
        <p className={styles.resultType}>{isBatch ? "Lote de producción" : "Producto"} · {source}</p>
        <dl>{fields.map(field => <div key={field.label}>
          <dt>{field.icon === "tag" ? <ReaderIcon mode="tag" /> : <OwnerIcon name={field.icon} />}{field.label}</dt>
          <dd>{field.value ?? "—"}</dd>
        </div>)}</dl>
        {isBatch && <Link href="/admin/produccion">Ver confecciones <span aria-hidden="true">→</span></Link>}
      </div>
    </div>
  </section>;
}

function ReaderIcon({ mode }: { mode: "usb" | "camera" | "tag" }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {mode === "usb" ? <><path d="M12 21V3m-3 3 3-3 3 3M12 15l-5-3V9m5 9 5-3v-4" /><circle cx="7" cy="8" r="1.4" /><path d="M15.5 8h3v3h-3z" /></>
      : mode === "tag" ? <><path d="M3 3h9l9 9-9 9-9-9Z" /><circle cx="7.5" cy="7.5" r="1" /></>
      : <><path d="M3 7h4l2-3h6l2 3h4v13H3Z" /><circle cx="12" cy="13" r="3.5" /></>}
  </svg>;
}

export default function Scanner() {
  const { subscribe, connected } = useScanner();
  const [readerMode, setReaderMode] = useState<"usb" | "camera">(() => connected ? "usb" : "camera");
  const [code, setCode] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState("");
  const sequence = useRef(0);

  async function lookup(value: string, origin: string) {
    const clean = value.trim();
    const version = ++sequence.current;
    setResult(null);
    if (!clean || clean.length > 100) {
      setBusy(false);
      setError("Ingresa un código válido de hasta 100 caracteres.");
      return;
    }

    setBusy(true);
    setError("");
    setCode(clean);
    setSource(origin);
    try {
      const response = await api.get<Result>(`/operations/scan?code=${encodeURIComponent(clean)}`);
      if (sequence.current === version) setResult(response.data);
    } catch (cause) {
      if (sequence.current === version) setError(errorMessage(cause));
    } finally {
      if (sequence.current === version) setBusy(false);
    }
  }

  useEffect(() => {
    if (readerMode === "usb") return subscribe(value => void lookup(value, "Lector conectado"));
  }, [readerMode, subscribe]);

  return <div className={styles.page}>
    <header className={styles.heading}>
      <span className={styles.icon}><OwnerIcon name="scan" /></span>
      <div><h1>Escáner de productos y lotes</h1><p>Identifica una prenda o un lote de producción por su código.</p></div>
    </header>
    <div className={styles.workspace}>
      <section className={styles.panel} aria-labelledby="scan-method">
        <header className={styles.panelHeading}>
          <span className={styles.panelIcon}><ReaderIcon mode={readerMode} /></span>
          <h2 id="scan-method">Método de lectura</h2>
        </header>
        <div className={styles.tabs} role="group" aria-label="Tipo de lector">
          <button type="button" aria-pressed={readerMode === "usb"} onClick={() => setReaderMode("usb")}><ReaderIcon mode="usb" /> Lector USB</button>
          <button type="button" aria-pressed={readerMode === "camera"} onClick={() => setReaderMode("camera")}><ReaderIcon mode="camera" /> Celular o cámara</button>
        </div>
        {readerMode === "usb"
          ? <div className={styles.readerContent} data-device="usb" data-connected={connected}><ScannerStatus /></div>
          : <div className={styles.readerContent} data-device="camera"><CameraBarcodeReader framed onScan={value => void lookup(value, "Escaneo con cámara")} /></div>}
      </section>
      <section className={styles.panel} aria-labelledby="scan-lookup">
        <header className={styles.panelHeading}>
          <span className={styles.panelIcon}><OwnerIcon name="search" /></span>
          <h2 id="scan-lookup">Consulta manual</h2>
        </header>
        <form className={styles.manual} onSubmit={event => {
          event.preventDefault();
          void lookup(code, "Entrada manual o lector en modo teclado");
        }}>
          <label htmlFor="scanner-code">Código de barras, SKU o lote</label>
          <div className={styles.codeField}>
            <OwnerIcon name="scan" />
            <input id="scanner-code" required maxLength={100} value={code} onChange={event => setCode(event.target.value)}
              autoComplete="off" spellCheck={false} placeholder="Escanea aquí o escribe el código…" aria-describedby="scanner-hint" />
          </div>
          <button type="submit" disabled={busy} className={styles.consult}><OwnerIcon name="search" />{busy ? "Consultando…" : "Consultar código"}</button>
          <p id="scanner-hint">La consulta solo muestra información de la prenda o del lote.</p>
        </form>
        <div className={styles.codeTypes}>
          <strong>Tipos de código</strong>
          <span><ReaderIcon mode="tag" />SKU</span><span><OwnerIcon name="scan" />Código de barras</span><span><OwnerIcon name="layers" />Lote</span>
        </div>
        <div className={styles.output} aria-live="polite" aria-busy={busy}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <div className={styles.empty}>
            <span className={styles.resultTarget}><OwnerIcon name="box" /></span>
            <strong>{busy ? "Buscando el código…" : result ? "Resultado listo" : "El resultado aparecerá aquí"}</strong>
            <p>{result ? "Consulta la ficha debajo o escanea el siguiente código."
              : "Después de escanear o consultar el código, verás la información de la prenda o del lote."}</p>
          </div>
        </div>
      </section>
    </div>
    <div aria-live="polite">{result && <ScanResult result={result} source={source} />}</div>
  </div>;
}
