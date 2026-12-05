"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { catalogApi } from "@/lib/api";
import { errorMessage } from "@/lib/operations";
import type { Product, ProductDetail, Variant } from "@/types";
import admin from "./Admin.module.css";
import styles from "./BarcodeLabels.module.css";
import PendingLabels, { LabelIcon } from "./PendingLabels";
import BarcodeGraphic from "./BarcodeGraphic";
import OwnerIcon from "./OwnerIcon";

const MAX_LABELS = 100;
type CatalogProduct = Product & { image_url?: string | null };

function Label({ name, variant }: { name: string; variant: Variant }) {
  return (
    <article className={styles.label}>
      <strong>{name}</strong>
      <span>Talla {variant.size} · {variant.color}</span>
      <BarcodeGraphic value={variant.barcode} />
      <span className={styles.code}>{variant.barcode}</span>
    </article>
  );
}

export default function BarcodeLabels({ initialProductId }: { initialProductId: number | null }) {
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState({ search: "", page: 1 });
  const [products, setProducts] = useState<Product[]>([]);
  const [productImages, setProductImages] = useState<Record<number, string>>({});
  const [pages, setPages] = useState(1);
  const [listing, setListing] = useState(true);
  const [listError, setListError] = useState("");
  const [productId, setProductId] = useState(initialProductId);
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [productError, setProductError] = useState("");
  const [copies, setCopies] = useState<Record<number, number>>({});
  const [printItems, setPrintItems] = useState<{ name: string; variant: Variant }[]>([]);

  useEffect(() => {
    if (!printItems.length) return;
    const timer = window.setTimeout(() => window.print(), 0);
    return () => window.clearTimeout(timer);
  }, [printItems]);

  useEffect(() => {
    let current = true;
    setListing(true);
    setListError("");
    catalogApi.listProducts({ ...query, page_size: 20, only_active: true }).then(
      ({ data, meta }) => {
        if (current) {
          setProducts(data);
          setProductImages(previous => ({
            ...previous,
            ...Object.fromEntries((data as CatalogProduct[]).map(item => [item.id, item.image_url ?? ""])),
          }));
          setPages(Math.max(meta.total_pages ?? 1, 1));
          setListing(false);
        }
      },
      error => {
        if (current) {
          setListError(errorMessage(error));
          setListing(false);
        }
      },
    );
    return () => { current = false; };
  }, [query]);

  useEffect(() => {
    setProduct(null);
    setProductError("");
    setCopies({});
    if (!productId) return;
    let current = true;
    catalogApi.getProduct(productId).then(({ data }) => {
      if (current) {
        setProduct(data);
        const first = data.is_active && data.variants.find(v => v.is_active);
        if (first) setCopies({ [first.id]: 1 });
      }
    }, error => {
      if (current) setProductError(errorMessage(error));
    });
    return () => { current = false; };
  }, [productId]);

  const variants = product?.is_active ? product.variants.filter(v => v.is_active) : [];
  const total = variants.reduce((sum, v) => sum + (copies[v.id] ?? 0), 0);
  const selected = variants.find(v => copies[v.id] > 0);
  const ready = total > 0 && total <= MAX_LABELS;

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <span className={styles.iconTile}><OwnerIcon name="scan" /></span>
        <div>
          <h1>Impresión de códigos de barras</h1>
          <p>Elige una prenda y cuántas etiquetas necesitas imprimir por cada talla y color.</p>
        </div>
      </header>
      <PendingLabels onPrint={setPrintItems} productImages={productImages} />
      <section className={styles.panel} aria-labelledby="product-labels-title">
        <header className={styles.sectionHeading}>
          <span className={styles.iconTile}><OwnerIcon name="search" /></span>
          <div>
            <h2 id="product-labels-title">Buscar o generar etiquetas por producto</h2>
            <p>Encuentra un producto por nombre o SKU y genera sus etiquetas.</p>
          </div>
        </header>
        <div className={styles.productSearch}>
          <form className={styles.searchForm} onSubmit={e => { e.preventDefault(); setQuery({ search: term.trim(), page: 1 }); }}>
            <label className={styles.searchField}>
              <OwnerIcon name="search" />
              <input type="search" aria-label="Buscar producto por nombre o SKU" value={term} onChange={e => setTerm(e.target.value)} placeholder="Nombre o SKU del producto…" />
            </label>
            <button type="submit" className={styles.primary} disabled={listing}><OwnerIcon name="search" /> Buscar</button>
          </form>
          {listError && <p className={admin.error} role="alert">{listError}</p>}
          <label className={styles.productSelect}>Producto
            <select value={productId ?? ""} onChange={e => setProductId(Number(e.target.value) || null)}>
              <option value="">{listing ? "Cargando…" : listError ? "No se pudieron cargar los productos" : products.length === 0 ? "0 productos encontrados" : "Selecciona un producto"}</option>
              {productId !== null && !products.some(p => p.id === productId) &&
                <option value={productId}>{product?.name ?? "Producto seleccionado"}</option>}
              {products.map(p => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}
            </select>
          </label>
          <div className={styles.pagination}>
            <button type="button" className={styles.outline} disabled={listing || query.page <= 1}
              onClick={() => setQuery({ ...query, page: query.page - 1 })}>Anterior</button>
            <span>Página {query.page} de {pages}</span>
            <button type="button" className={styles.outline} disabled={listing || query.page >= pages}
              onClick={() => setQuery({ ...query, page: query.page + 1 })}>Siguiente</button>
          </div>
        </div>
      </section>
      {productError && <p className={admin.error} role="alert">{productError}</p>}
      {productId && !product && !productError && <p role="status">Cargando etiquetas…</p>}
      {product && (
        <section className={`${styles.panel} ${styles.productDetails}`} aria-label="Etiquetas del producto">
          <header className={styles.sectionHeading}>
            <span className={styles.iconTile}><OwnerIcon name="shirt" /></span>
            <div>
              <h2>{product.name}</h2>
              <Link href={`/admin/productos/${product.id}`}>Editar producto y variantes →</Link>
            </div>
          </header>
          {variants.length === 0 && <p><strong>0 variantes activas</strong>. Activa el producto y agrega una talla y un color para imprimir.</p>}
          <div className={styles.quantities}>
            {variants.map(v => (
              <label key={v.id}>
                Talla {v.size} · {v.color} <small>{v.barcode}</small>
                <input type="number" min={0} max={MAX_LABELS} step={1} value={copies[v.id] ?? 0}
                  onChange={e => {
                    const count = e.target.valueAsNumber;
                    setCopies(previous => ({ ...previous, [v.id]: Number.isInteger(count) ? Math.min(MAX_LABELS, Math.max(0, count)) : 0 }));
                  }} />
              </label>
            ))}
          </div>
          {selected && <div className={styles.preview}><Label name={product.name} variant={selected} /></div>}
          {total > MAX_LABELS && <p role="alert">Selecciona hasta {MAX_LABELS} etiquetas por impresión.</p>}
          <button type="button" className={styles.primary} disabled={!ready} onClick={() => setPrintItems(
            variants.flatMap(variant => Array.from({ length: copies[variant.id] ?? 0 }, () => ({
              name: product.name, variant,
            })))
          )}>
            <LabelIcon name="print" /> Imprimir etiquetas ({total})
          </button>
        </section>
      )}
      {printItems.length > 0 && createPortal(
        <div className={styles.sheet}>
          {printItems.map((item, index) => <Label key={index} name={item.name} variant={item.variant} />)}
        </div>, document.body,
      )}
    </div>
  );
}
