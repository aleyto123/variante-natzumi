"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { catalogApi, ApiClientError } from "@/lib/api";
import { useAdmin } from "./AdminSession";

export default function DeleteProduct({ productId, name, disabled }: {
  productId: number; name: string; disabled: boolean;
}) {
  const user = useAdmin();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open) dialog.current?.close();
  }, [open]);

  if (!user.roles.some(role => role === "DUENO" || role === "ADMIN")) return null;

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await catalogApi.deleteProduct(productId);
      router.replace("/admin/productos");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : "No recibimos confirmación de la eliminación. Revisa la lista de productos antes de intentarlo otra vez.");
      setBusy(false);
    }
  }

  return <div className="mt-6 max-w-xl border-t border-ink-200 pt-5">
    <button type="button" disabled={disabled || busy} onClick={() => { setError(""); setOpen(true); }}
      className="rounded-lg border border-red-300 px-4 py-2 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
      Eliminar producto
    </button>
    <dialog ref={dialog} aria-labelledby="delete-product-title"
      onCancel={event => { if (busy) event.preventDefault(); else setOpen(false); }}
      onClose={() => setOpen(false)}
      className="w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-ink-200 p-6 text-ink-900 shadow-xl backdrop:bg-black/40">
      <h2 id="delete-product-title" className="text-xl font-bold">¿Eliminar «{name}»?</h2>
      <p className="mt-3">Se eliminarán el producto, sus tallas y colores, precios, existencias y fotografías. Esta acción no puede deshacerse.</p>
      <p className="mt-3 text-sm text-ink-600">Los productos con pedidos o confecciones registrados conservarán su historial y no podrán eliminarse.</p>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" disabled={busy} onClick={() => setOpen(false)}
          className="rounded-lg border border-ink-200 px-4 py-2 disabled:opacity-50">Cancelar</button>
        <button type="button" disabled={busy} onClick={() => void remove()}
          className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white disabled:opacity-50">
          {busy ? "Eliminando…" : "Eliminar definitivamente"}
        </button>
      </div>
    </dialog>
  </div>;
}
