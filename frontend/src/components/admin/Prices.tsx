"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { errorMessage, money } from "@/lib/operations";
import type { VariantOption } from "./Materials";
import styles from "./Prices.module.css";

type PriceList = { id: number; code: string };

export default function Prices() {
  const [rows, setRows] = useState<VariantOption[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    api.get<VariantOption[]>("/operations/variants", { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setRows(data); })
      .catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const variantId = Number(fields.get("variant"));
    const price = String(fields.get("price") ?? "");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.get<PriceList[]>("/price-lists?page_size=100");
      const list = data.find(item => item.code === "MINORISTA") ??
        (await api.post<PriceList>("/price-lists", { code: "MINORISTA", name: "Venta minorista", currency: "PEN" })).data;
      await api.put(`/variants/${variantId}/prices/${list.id}`, { price });
      setRows(previous => previous.map(row => row.id === variantId ? { ...row, price } : row));
      setNotice("Precio publicado.");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return <div className={styles.page}>
    <header className={styles.heading}>
      <span className={styles.tagIcon} aria-hidden="true" />
      <div>
        <h1>Precios de venta <span className={styles.rays} aria-hidden="true" /></h1>
        <p>Publica el precio por talla y color en la lista MINORISTA.</p>
      </div>
    </header>

    <section className={styles.card} aria-label="Publicar precio minorista">
      <div className={styles.art} aria-hidden="true">
        <span className={styles.cloud} /><span className={styles.loop} />
        <span className={styles.decorativeTag}>%</span><span className={styles.rays} />
      </div>
      <form onSubmit={publish} className={styles.form}>
        <label>Variante
          <select name="variant" required defaultValue="" disabled={busy || loading || !rows.length}>
            <option value="">{loading ? "Cargando variantes…" : rows.length ? "Seleccionar variante…" : "No hay variantes disponibles"}</option>
            {rows.map(row => <option key={row.id} value={row.id}>
              {row.name} · T{row.size} · {row.color} ({row.price != null ? money(row.price) : "Sin precio"})
            </option>)}
          </select>
        </label>
        <label>Precio en soles
          <span className={styles.amount}><span aria-hidden="true">S/</span>
            <input name="price" required type="number" min="0.01" step="0.01" placeholder="0.00" disabled={busy} />
          </span>
        </label>
        <button type="submit" className={styles.publish} disabled={busy || loading || !rows.length}>
          <span className={styles.tagIcon} aria-hidden="true" />{busy ? "Publicando…" : "Publicar precio"}
        </button>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {notice && <p className={styles.notice} role="status">{notice}</p>}
      </form>
    </section>
  </div>;
}
