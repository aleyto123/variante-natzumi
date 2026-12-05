"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useAdmin } from "@/components/admin/AdminSession";
import { inventoryApi } from "@/lib/api";
import { errorMessage, money } from "@/lib/operations";
import type { InventoryRead } from "@/types";

export default function InventoryVariantPage() {
  const { variantId } = useParams<{ variantId: string }>();
  const id = Number(variantId);
  const user = useAdmin();
  const [item, setItem] = useState<InventoryRead | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    setItem(null);
    setError("");
    setLoading(true);
    if (!Number.isSafeInteger(id) || id <= 0) {
      setError("La prenda seleccionada no está disponible.");
      setLoading(false);
      return;
    }
    inventoryApi.getInventory(id).then(({ data }) => {
      if (current) setItem(data);
    }).catch(cause => { if (current) setError(errorMessage(cause)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [id]);

  const variant = item?.variant;

  return <div>
    <Link href="/admin/inventario" className="text-brand-600 hover:underline">← Volver al almacén</Link>
    {loading ? <p role="status">Cargando la prenda…</p> : error ? <p role="alert">{error}</p> : variant && item ? <>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <h1>{variant.product_name}</h1>
        <span className="rounded-full bg-brand-50 px-3 py-1 text-sm text-brand-700">Variante</span>
      </div>
      <p>Talla {variant.size} · {variant.color}</p>
      <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className="grid place-items-center rounded-2xl border border-ink-100 bg-white p-4">
          {variant.image_url ? <Image src={variant.image_url} alt={variant.product_name}
            width={360} height={440} unoptimized
            className="h-auto max-h-[440px] w-full rounded-xl object-contain" />
            : <p>0 fotografías de este modelo.</p>}
        </div>
        <section className="min-w-0 rounded-2xl border border-ink-100 bg-white p-6" aria-label="Características de la variante">
          <h2>Características de la prenda</h2>
          {variant.description && <p>{variant.description}</p>}
          <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
            <dt className="text-ink-500">Talla</dt><dd>{variant.size}</dd>
            <dt className="text-ink-500">Color</dt><dd>{variant.color}</dd>
            <dt className="text-ink-500">Precio por unidad</dt><dd>{variant.price === null ? "Sin precio publicado" : money(variant.price)}</dd>
            <dt className="text-ink-500">Unidades en stock</dt><dd className="text-xl font-bold">{item.quantity}</dd>
            <dt className="text-ink-500">Código de barras</dt><dd className="break-all">{variant.barcode}</dd>
            <dt className="text-ink-500">Código de la prenda</dt><dd className="break-all">{variant.sku}</dd>
            <dt className="text-ink-500">Estado</dt><dd>{variant.is_active ? "Activa" : "Inactiva"}</dd>
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/admin/inventario/movimientos?variante=${id}`}
              className="rounded-xl border border-ink-200 px-4 py-2">Ver movimientos</Link>
            {user.permissions.includes("inventory:write") && <Link
              href={`/admin/inventario/ajuste/${id}`}
              className="rounded-xl bg-brand-500 px-4 py-2 text-white">Ajustar unidades</Link>}
            {user.permissions.includes("catalog:write") && <Link
              href={`/admin/productos/${variant.product_id}`}
              className="rounded-xl border border-ink-200 px-4 py-2">Editar producto</Link>}
          </div>
        </section>
      </div>
    </> : <p role="alert">No se encontraron los datos de esta prenda.</p>}
  </div>;
}
