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
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("0");

  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [categoryError, setCategoryError] = useState("");

  useEffect(() => {
    catalogApi
      .listCategories({ page_size: 100 })
      .then(({ data }) => setCategories(data ?? []))
      .catch(() => setCategoryError("No se pudieron cargar las categorías. Recarga la página para volver a intentar."));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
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
      if (productId) {
        await catalogApi.updateProduct(productId, payload as ProductUpdate);
      } else {
        await catalogApi.createProduct({
          ...payload,
          initial_variant: { size: size.trim(), color: color.trim(), price: Number(price), stock: Number(stock) },
        } satisfies ProductCreate);
        router.push("/admin/productos");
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
          <fieldset className={create.variant} disabled={saving}>
            <legend>Primera talla y color</legend>
            <p>Al guardar se genera su etiqueta de código de barras.</p>
            <div className={create.row}>
              <label>Talla <input required maxLength={30} value={size} onChange={event => setSize(event.target.value)} list="new-product-sizes" placeholder="Selecciona o escribe una talla" /></label>
              <datalist id="new-product-sizes">{[4, 6, 8, 10, 12].map(value => <option key={value} value={value} />)}</datalist>
              <label>Color <input required maxLength={40} value={color} onChange={event => setColor(event.target.value)} list="new-product-colors" placeholder="Selecciona o escribe un color" /></label>
              <datalist id="new-product-colors">{["Rosa", "Lila", "Azul", "Azul marino", "Blanco", "Negro", "Amarillo", "Verde", "Beige"].map(value => <option key={value} value={value} />)}</datalist>
            </div>
            <div className={create.row}>
              <label>Precio (S/)<input type="number" min="0" max="99999999.99" step="0.01" required value={price} onChange={event => setPrice(event.target.value)} /></label>
              <label>Existencias<input type="number" min="0" max="1000000" step="1" required value={stock} onChange={event => setStock(event.target.value)} /></label>
            </div>
          </fieldset>
          {error && <p className={create.error} role="alert">{error}</p>}
          <div className={create.actions}>
            <button type="submit" className={create.primary} disabled={saving || !!categoryError}>{saving ? "Guardando…" : "＋ Crear producto"}</button>
            <Link href="/admin/productos">Volver</Link>
          </div>
        </form>

        <aside className={create.side} aria-hidden="true">
          <div className={create.art} aria-hidden="true">
            <Image src="/products/floating/polera-osito.webp" width={240} height={240} alt="" unoptimized />
            <div className={create.folded}><i /><i /><i /></div>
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
