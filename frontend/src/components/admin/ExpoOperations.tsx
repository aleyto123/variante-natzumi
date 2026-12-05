"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { errorMessage, money } from "@/lib/operations";
import { useAdmin } from "./AdminSession";
import styles from "./Admin.module.css";

type StockRow = { id: number; name: string; sku: string; size: string; color: string; stock: number };
type OrderRow = { id: number; code: string; full_name: string; total: string; status: string; units: number };
type SaleRow = { codigo: string; fecha: string; total: string; unidades: number; simulada: boolean };
type OrderData = { orders: OrderRow[]; history: SaleRow[] };

function useData<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState("Cargando…");
  const reload = useCallback(async () => {
    try {
      setData((await api.get<T>(path, { cache: "no-store" })).data);
      setStatus("");
    } catch (error) {
      setStatus(errorMessage(error));
    }
  }, [path]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, status, reload };
}

export function Inventory() {
  const canWrite = useAdmin().permissions.includes("inventory:write");
  const { data, status, reload } = useData<StockRow[]>("/expo/inventory");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState<number | null>(null);
  const rows = (data ?? []).filter(row => `${row.name} ${row.sku} ${row.size} ${row.color}`
    .toLowerCase().includes(search.trim().toLowerCase()));

  async function save(event: FormEvent<HTMLFormElement>, row: StockRow) {
    event.preventDefault();
    const value = Number(new FormData(event.currentTarget).get("stock"));
    setSaving(row.id);
    setMessage("");
    try {
      await api.patch(`/expo/inventory/${row.id}`, { stock: value, expected: row.stock });
      await reload();
      setMessage("Existencias actualizadas.");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(null);
    }
  }

  return <section className={styles.card}>
    <h1>Existencias</h1>
    {data && <p>{data.reduce((sum, row) => sum + row.stock, 0)} unidades en inventario</p>}
    <label className="my-4 grid max-w-sm gap-1">Buscar por prenda, talla o color
      <input className="rounded border px-3 py-2" value={search} onChange={event => setSearch(event.target.value)} />
    </label>
    <p role="status">{status || message}</p>
    {data && <div className="overflow-auto"><table className="w-full text-left text-sm">
      <thead><tr><th>Prenda y SKU</th><th>Talla</th><th>Color</th><th>Unidades</th></tr></thead>
      <tbody>{rows.map(row => <tr className="border-t" key={row.id}>
        <td className="py-2"><strong>{row.name}</strong> <small>{row.sku}</small></td><td>{row.size}</td><td>{row.color}</td>
        <td>{canWrite ? <form className="flex gap-2" key={row.stock} onSubmit={event => void save(event, row)}>
          <input className="w-20 rounded border px-2" aria-label={`Existencias de ${row.name}, talla ${row.size}, ${row.color}`}
            name="stock" type="number" min={0} max={1000000} required defaultValue={row.stock} />
          <button className="rounded border px-2" disabled={saving !== null}>Guardar</button>
        </form> : row.stock}</td>
      </tr>)}</tbody>
    </table></div>}
  </section>;
}

export function Orders() {
  const canWrite = useAdmin().permissions.includes("orders:write");
  const { data, status, reload } = useData<OrderData>("/expo/orders");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const statusLabel: Record<string, string> = { DRAFT: "Pendiente", CONFIRMED: "Confirmado", COMPLETED: "Cerrado" };

  async function advance(order: OrderRow) {
    setSaving(true);
    setMessage("");
    try {
      await api.patch(`/expo/orders/${order.id}`, { status: order.status === "DRAFT" ? "CONFIRMED" : "COMPLETED" });
      await reload();
      setMessage("Pedido actualizado.");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return <div className="grid gap-4">
    <section className={styles.card}>
      <h1>Pedidos web</h1>
      <p role="status">{status || message}</p>
      {data && (data.orders.length ? <ul className="divide-y">{data.orders.map(order => <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><strong>{order.code}</strong><p>{order.full_name} · {order.units} prendas · {money(order.total)}</p></div>
        <span>{statusLabel[order.status] ?? order.status}</span>
        {canWrite && (order.status === "DRAFT" || order.status === "CONFIRMED") &&
          <button className="rounded border px-3 py-1" disabled={saving} onClick={() => void advance(order)}>{order.status === "DRAFT" ? "Confirmar" : "Cerrar pedido"}</button>}
      </li>)}</ul> : <p>Los pedidos registrados desde la tienda aparecen aquí.</p>)}
    </section>
    {data && <section className={styles.card}>
      <h2>Ventas anteriores</h2>
      <p>{data.history.length} ventas · {data.history.filter(row => row.simulada).length} simuladas</p>
      <div className="overflow-auto"><table className="mt-3 w-full text-left text-sm">
        <thead><tr><th>Fecha</th><th>Pedido</th><th>Unidades</th><th>Importe</th><th>Tipo</th></tr></thead>
        <tbody>{data.history.map(row => <tr className="border-t" key={row.codigo}>
          <td className="py-2">{row.fecha}</td><td>{row.codigo}</td><td>{row.unidades}</td><td>{money(row.total)}</td><td>{row.simulada ? "Simulada" : "Histórica"}</td>
        </tr>)}</tbody>
      </table></div>
    </section>}
  </div>;
}
