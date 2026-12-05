"use client";

import { useState } from "react";
import { catalogApi, ApiClientError } from "@/lib/api";
import type { Variant, VariantCreate } from "@/types";

/**
 * Gestión de variantes (talla + color) de un producto.
 * Crear: POST /products/{id}/variants
 * Editar: PATCH /variants/{id}
 */
export default function VariantsEditor({
  productId,
  initialVariants,
}: {
  productId: number;
  initialVariants: Variant[];
}) {
  const [variants, setVariants] = useState<Variant[]>(initialVariants);
  const [sku, setSku] = useState("");
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const body: VariantCreate = {
        sku: sku.trim() || undefined,
        size: size.trim(),
        color: color.trim(),
        price: Number(price),
        stock: Number(stock),
        is_active: true,
      };
      const { data } = await catalogApi.createVariant(productId, body);
      setVariants((prev) => [...prev, data]);
      setSku("");
      setSize("");
      setColor("");
      setPrice("");
      setStock("0");
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "No se pudo agregar."
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveOffer(event: React.FormEvent<HTMLFormElement>, variantId: number) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError("");
    setSaving(true);
    try {
      const { data } = await catalogApi.updateVariant(variantId, {
        price: Number(fields.get("price")),
        stock: Number(fields.get("stock")),
      });
      setVariants((current) => current.map((item) => item.id === data.id ? data : item));
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(v: Variant) {
    setError(null);
    try {
      const { data } = await catalogApi.updateVariant(v.id, {
        is_active: !v.is_active,
      });
      setVariants((prev) => prev.map((x) => (x.id === v.id ? data : x)));
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "No se pudo actualizar."
      );
    }
  }

  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-ink-900">
        Variantes (talla y color)
      </h2>

      <div className="mt-4 overflow-hidden rounded-xl border border-ink-100 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink-100 bg-ink-50 text-xs uppercase tracking-wide text-ink-500">
            <tr>
              <th className="px-4 py-3 font-medium">SKU</th>
              <th className="px-4 py-3 font-medium">Talla</th>
              <th className="px-4 py-3 font-medium">Color</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Precio y existencias</th>
              <th className="px-4 py-3 font-medium text-right">Acción</th>
            </tr>
          </thead>
          <tbody>
            {variants.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-ink-400">
                  0 variantes registradas.
                </td>
              </tr>
            ) : (
              variants.map((v) => (
                <tr
                  key={v.id}
                  className="border-b border-ink-100 last:border-0"
                >
                  <td className="px-4 py-3 font-mono text-xs text-ink-500">
                    {v.sku}
                    <small className="block">{v.barcode}</small>
                  </td>
                  <td className="px-4 py-3">{v.size}</td>
                  <td className="px-4 py-3">{v.color}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        v.is_active
                          ? "bg-green-50 text-green-700"
                          : "bg-ink-100 text-ink-500"
                      }`}
                    >
                      {v.is_active ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => saveOffer(event, v.id)}>
                      <label className="grid gap-1 text-xs">Precio (S/)
                        <input className="w-24 rounded border px-2 py-1" name="price" type="number" required min="0" max="99999999.99" step="0.01" defaultValue={v.price ?? ""} />
                      </label>
                      <label className="grid gap-1 text-xs">Existencias
                        <input className="w-24 rounded border px-2 py-1" name="stock" type="number" required min="0" max="1000000" step="1" defaultValue={v.stock ?? 0} />
                      </label>
                      <button className="rounded border px-2 py-1 text-xs" disabled={saving}>Guardar</button>
                    </form>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => toggleActive(v)}
                      className="text-sm font-medium text-brand-600 hover:underline"
                    >
                      {v.is_active ? "Desactivar" : "Activar"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleAdd} className="mt-4 flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="variant-sku" className="block text-xs font-medium text-ink-500">SKU (opcional)</label>
          <input
            id="variant-sku"
            type="text"
            maxLength={64}
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            className="mt-1 w-32 rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-500">Talla</label>
          <input
            type="text"
            required
            value={size}
            onChange={(e) => setSize(e.target.value)}
            className="mt-1 w-24 rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-ink-500">Color</label>
          <input
            type="text"
            required
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="mt-1 w-32 rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
          />
        </div>
        <label className="grid gap-1 text-xs">Precio (S/)
          <input className="w-24 rounded-lg border px-2 py-2" type="number" min="0" max="99999999.99" step="0.01" required value={price} onChange={(event) => setPrice(event.target.value)} />
        </label>
        <label className="grid gap-1 text-xs">Existencias
          <input className="w-24 rounded-lg border px-2 py-2" type="number" min="0" max="1000000" step="1" required value={stock} onChange={(event) => setStock(event.target.value)} />
        </label>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-ink-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-ink-700 disabled:opacity-60"
        >
          {saving ? "…" : "Agregar"}
        </button>
      </form>

      {error ? (
        <p className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}
