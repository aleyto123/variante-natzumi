"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { inventoryApi, ApiClientError } from "@/lib/api";
import type { AdjustmentCreate, InventoryRead } from "@/types";
import InventoryVariantLink from "@/components/admin/InventoryVariantLink";

export default function AjusteInventarioPage() {
  const params = useParams<{ variantId: string }>();
  const router = useRouter();
  const variantId = Number(params.variantId);

  const [current, setCurrent] = useState<number | null>(null);
  const [item, setItem] = useState<InventoryRead | null>(null);
  const [loading, setLoading] = useState(true);

  const [newQuantity, setNewQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setCurrent(null);
    setItem(null);
    setNewQuantity("");
    setReason("");
    setDone(false);
    setError(null);
    if (!Number.isInteger(variantId) || variantId <= 0) {
      setLoading(false);
      return;
    }
    inventoryApi
      .getInventory(variantId)
      .then(({ data }) => {
        if (active) { setCurrent(data.quantity); setItem(data); }
      })
      .catch(() => { if (active) setCurrent(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [variantId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(false);

    const qty = Number(newQuantity);
    if (!Number.isInteger(qty) || qty < 0) {
      setError("La cantidad debe ser un número entero igual o mayor que cero.");
      return;
    }
    if (reason.trim().length < 3) {
      setError("El motivo es obligatorio (mínimo 3 caracteres).");
      return;
    }

    setSaving(true);
    try {
      const body: AdjustmentCreate = {
        variant_id: variantId,
        new_quantity: qty,
        reason: reason.trim(),
      };
      await inventoryApi.adjust(body);
      setDone(true);
      setCurrent(qty);
      setNewQuantity("");
      setReason("");
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "No se pudo ajustar."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-ink-400">Cargando…</p>;

  return (
    <div>
      <Link
        href="/admin/inventario"
        className="text-sm font-medium text-ink-500 hover:text-brand-600"
      >
        ← Inventario
      </Link>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink-900">
        Ajustar unidades en stock
      </h1>
      {item && <div className="mt-4"><InventoryVariantLink variant={item.variant} variantId={variantId} /></div>}

      <div className="mt-4 max-w-xl rounded-xl border border-ink-100 bg-white p-5">
        <div className="flex items-center justify-between">
          <span className="text-sm text-ink-500">Unidades actuales en stock</span>
          <span className="text-2xl font-bold text-ink-900">
            {current ?? "—"}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 max-w-xl space-y-5">
        <div>
          <label className="block text-sm font-medium text-ink-700">
            Cantidad total después del ajuste
          </label>
          <input
            type="number"
            min={0}
            step={1}
            required
            value={newQuantity}
            onChange={(e) => setNewQuantity(e.target.value)}
            className="mt-1 w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
          />
          <p className="mt-1 text-xs text-ink-400">
            La diferencia quedará registrada en el historial de movimientos.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-ink-700">
            Motivo (obligatorio)
          </label>
          <textarea
            rows={3}
            required
            minLength={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ej.: Conteo físico, merma por daño, corrección de carga…"
            className="mt-1 w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
          />
        </div>

        {error ? (
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
            {error}
          </p>
        ) : null}
        {done ? (
          <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            Ajuste registrado correctamente.
          </p>
        ) : null}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:opacity-60"
          >
            {saving ? "Ajustando…" : "Registrar ajuste"}
          </button>
          <button
            type="button"
            onClick={() => router.push("/admin/inventario")}
            className="rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-700 transition hover:bg-ink-50"
          >
            Volver
          </button>
        </div>
      </form>
    </div>
  );
}
