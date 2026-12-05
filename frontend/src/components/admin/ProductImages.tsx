"use client";

import Image from "next/image";
import { useState } from "react";
import { catalogApi } from "@/lib/api";
import { errorMessage } from "@/lib/operations";
import type { ProductImage, Variant } from "@/types";
import styles from "./Admin.module.css";

export default function ProductImages({ productId, initial, variants }: {
  productId: number; initial: ProductImage[]; variants: Variant[];
}) {
  const [images, setImages] = useState(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [variantId, setVariantId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload() {
    setBusy(true);
    setError("");
    try {
      for (const file of files) {
        const { data } = await catalogApi.uploadImage(productId, file, variantId ? Number(variantId) : undefined);
        setImages(previous => [...previous, data]);
        setFiles(previous => previous.filter(item => item !== file));
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function remove(image: ProductImage) {
    setBusy(true);
    setError("");
    try {
      await catalogApi.deleteImage(productId, image.id);
      setImages(previous => previous.filter(item => item.id !== image.id));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return <section className={`${styles.card} mt-6`} aria-label="Fotografías del producto">
    <h2>Fotografías del producto</h2>
    <p>La primera fotografía es la portada. Las fotos del modelo se comparten entre sus tallas y colores.</p>
    {images.length === 0 && <p>0 fotografías registradas.</p>}
    <div className="mb-4 flex flex-wrap gap-4">
      {images.map((image, index) => <article key={image.id} className="grid w-32 gap-2">
        <Image src={image.url} alt={`Foto ${index + 1}`} width={128} height={144} unoptimized
          className="h-36 w-32 rounded-xl bg-slate-50 object-contain" />
        <span>{index === 0 ? "Portada" : `Foto ${index + 1}`}</span>
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => void remove(image)}>Quitar foto</button>
      </article>)}
    </div>
    <div className={styles.form}>
      <label>Aplicar las nuevas fotos a
        <select value={variantId} onChange={event => setVariantId(event.target.value)} disabled={busy}>
          <option value="">Todo el modelo</option>
          {variants.filter(variant => variant.is_active).map(variant =>
            <option key={variant.id} value={variant.id}>Talla {variant.size} · {variant.color}</option>)}
        </select>
      </label>
      <label>Seleccionar fotografías
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy}
          onChange={event => setFiles(Array.from(event.target.files ?? []))} />
      </label>
      <small>JPG, PNG o WebP. Hasta 10 MB por imagen.</small>
      <div><button type="button" className={styles.primary} disabled={busy || !files.length} onClick={() => void upload()}>
        {busy ? "Guardando…" : `Subir fotografías (${files.length})`}
      </button></div>
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
  </section>;
}
