"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { catalogApi, ApiClientError } from "@/lib/api";
import DeleteProduct from "./DeleteProduct";
import OwnerIcon from "./OwnerIcon";
import create from "./NewProduct.module.css";
import type { Category, ProductCreate, ProductUpdate } from "@/types";

interface ProductFormProps {
  /** Si viene, el formulario está en modo edición. */
  productId?: number;
  initial?: {
    sku: string;
    name: string;
    description: string | null;
    category_id: number | null;
    is_active: boolean;
  };
}

export default function ProductForm({ productId, initial }: ProductFormProps) {
  const router = useRouter();
  const isEdit = typeof productId === "number";

  const [categories, setCategories] = useState<Category[]>([]);
  const [sku, setSku] = useState(initial?.sku ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [categoryId, setCategoryId] = useState<string>(
    initial?.category_id ? String(initial.category_id) : ""
  );
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createdProductId, setCreatedProductId] = useState<number | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [categoryError, setCategoryError] = useState("");

  useEffect(() => {
    if (!photo) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    catalogApi
      .listCategories({ page_size: 100 })
      .then(({ data }) => setCategories(data ?? []))
      .catch(() => setCategoryError("No se pudieron cargar las categorías. Recarga la página para volver a intentar."));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || photoError) return;
    setError(null);
    if (!sku.trim() || !name.trim() || (!isEdit && (!categoryId || !size.trim() || !color.trim()))) {
      setError("Completa los campos obligatorios.");
      return;
    }
    setSaved(false);
    setSaving(true);
    try {
      const payload = {
        sku: sku.trim(),
        name: name.trim(),
        description: description.trim() || null,
        category_id: categoryId ? Number(categoryId) : null,
        is_active: isActive,
      };
      let savedId = productId ?? createdProductId;
      if (savedId) {
        await catalogApi.updateProduct(savedId, payload as ProductUpdate);
      } else {
        const { data } = await catalogApi.createProduct({
          ...payload,
          initial_variant: { size: size.trim(), color: color.trim() },
        } satisfies ProductCreate);
        savedId = data.id;
        setCreatedProductId(data.id);
      }
      if (photo) {
        await catalogApi.uploadImage(savedId, photo);
        setPhoto(null);
      }
      if (!isEdit) {
        router.push(`/admin/etiquetas?producto=${savedId}`);
        return;
      }
      setSaved(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "No se pudo guardar."
      );
    } finally {
      setSaving(false);
    }
  }

  if (!isEdit) return (
    <div className={create.page}>
      <nav className={create.breadcrumb} aria-label="Ruta del producto">
        <Link href="/admin">Panel de Gestión</Link><span aria-hidden="true">›</span>
        <Link href="/admin/productos">Productos</Link><span aria-hidden="true">›</span>
        <strong aria-current="page">Nuevo producto</strong>
      </nav>
      <header className={create.title}>
        <span><OwnerIcon name="shirt" /></span>
        <div><h1>Nuevo producto</h1><p>Registra un nuevo producto en tu catálogo.</p></div>
      </header>

      <div className={create.layout}>
        <form onSubmit={handleSubmit} className={create.form}>
          <div className={create.row}>
            <label><span>SKU <b className={create.required} aria-hidden="true">*</b></span><input required maxLength={64} value={sku} onChange={event => setSku(event.target.value)} placeholder="Ingresa el código del producto (ej. POL-001)" /></label>
            <label><span>Nombre <b className={create.required} aria-hidden="true">*</b></span><input required maxLength={200} value={name} onChange={event => setName(event.target.value)} placeholder="Ingresa el nombre del producto" /></label>
          </div>
          <label>Descripción <textarea rows={4} value={description} onChange={event => setDescription(event.target.value)} placeholder="Describe el material, los detalles o el diseño." /></label>
          <div className={`${create.row} ${create.categoryRow}`}>
            <label><span>Categoría <b className={create.required} aria-hidden="true">*</b></span>
              <select required value={categoryId} onChange={event => setCategoryId(event.target.value)}>
                <option value="">Selecciona una categoría</option>
                {categories.filter(category => category.is_active).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label className={create.toggle}>
              <input type="checkbox" role="switch" checked={isActive} onChange={event => setIsActive(event.target.checked)} />
              <span><strong>Producto activo</strong><small>Se mostrará en ventas e inventario.</small></span>
            </label>
          </div>
          {categoryError && <p className={create.error} role="alert">{categoryError}</p>}
          <label>Foto del producto
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={saving} aria-invalid={!!photoError} aria-describedby="product-photo-help" onChange={event => {
              const file = event.target.files?.[0] ?? null;
              setPhoto(file);
              const invalid = file && (file.size === 0 || file.size > 10 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type));
              setPhotoError(invalid ? "Selecciona una imagen JPG, PNG o WebP de hasta 10 MB." : "");
            }} />
            <small id="product-photo-help">JPG, PNG o WebP, hasta 10 MB.</small>
          </label>
          {photoError && <p className={create.error} role="alert">{photoError}</p>}
          <fieldset className={create.variant} disabled={saving || createdProductId !== null}>
            <legend>Primera talla y color</legend>
            <p>Al guardar se genera su etiqueta de código de barras.</p>
            <div className={create.row}>
              <label>Talla <input required maxLength={30} value={size} onChange={event => setSize(event.target.value)} list="new-product-sizes" placeholder="Selecciona o escribe una talla" /></label>
              <datalist id="new-product-sizes">{[4, 6, 8, 10, 12].map(value => <option key={value} value={value} />)}</datalist>
              <label>Color <input required maxLength={40} value={color} onChange={event => setColor(event.target.value)} list="new-product-colors" placeholder="Selecciona o escribe un color" /></label>
              <datalist id="new-product-colors">{["Rosa", "Lila", "Azul", "Azul marino", "Blanco", "Negro", "Amarillo", "Verde", "Beige"].map(value => <option key={value} value={value} />)}</datalist>
            </div>
          </fieldset>
          {error && <p className={create.error} role="alert">{createdProductId ? "El producto ya está registrado. Puedes reintentar guardar la foto. " : ""}{error}</p>}
          <div className={create.actions}>
            <button type="submit" className={create.primary} disabled={saving || !!photoError || !!categoryError}>{saving ? "Guardando…" : createdProductId ? "Continuar a etiquetas" : "＋ Crear producto"}</button>
            <Link href="/admin/productos">Volver</Link>
          </div>
        </form>

        <aside className={create.side} aria-label="Vista previa de la foto">
          <div className={create.art} aria-hidden="true">
            <Image src="/products/floating/polera-osito.webp" width={240} height={240} alt="" unoptimized />
            <div className={create.folded}><i /><i /><i /></div>
          </div>
          <div className={create.preview}>
            {preview && !photoError ? <Image src={preview} alt="Vista previa del producto" fill unoptimized sizes="(max-width: 900px) 90vw, 400px" /> : <>
              <span className={create.pictureIcon} aria-hidden="true"><i /></span>
              <h2>Vista previa</h2><p>La imagen del producto se mostrará aquí.</p>
            </>}
          </div>
          <div className={create.tips}>
            <h2><span aria-hidden="true">ⓘ</span> Consejos para una buena imagen</h2>
            <ul><li>Usa una foto clara y bien iluminada.</li><li>Muestra el producto completo.</li><li>Elige un fondo limpio y neutro.</li><li>Formato JPG, PNG o WebP, hasta 10 MB.</li></ul>
          </div>
        </aside>
      </div>
    </div>
  );

  return (
    <>
    <form onSubmit={handleSubmit} className="max-w-xl space-y-5">
      <div>
        <label className="block text-sm font-medium text-ink-700">SKU</label>
        <input
          type="text"
          required
          value={sku}
          onChange={(e) => setSku(e.target.value)}
          className="mt-1 w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-ink-700">Nombre</label>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-ink-700">
          Descripción
        </label>
        <textarea
          rows={3}
          value={description ?? ""}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-ink-700">
          Categoría
        </label>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="mt-1 w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
        >
          <option value="">Sin categoría</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <label className="flex items-center gap-2 text-sm text-ink-700">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
        />
        Producto activo
      </label>

      {error ? (
        <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Guardado correctamente.
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:opacity-60"
        >
          {saving ? "Guardando…" : isEdit ? "Guardar cambios" : "Crear producto"}
        </button>
        <Link
          href="/admin/productos"
          className="rounded-lg border border-ink-200 px-4 py-2 text-sm font-medium text-ink-700 transition hover:bg-ink-50"
        >
          Volver
        </Link>
      </div>
    </form>
    {isEdit && productId && <DeleteProduct productId={productId} name={initial?.name ?? name} disabled={saving} />}
    </>
  );
}
