"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import OwnerIcon from "@/components/admin/OwnerIcon";
import { useAdmin } from "@/components/admin/AdminSession";
import { catalogApi, ApiClientError } from "@/lib/api";
import type { Category, Product } from "@/types";
import styles from "./Products.module.css";

const PAGE_SIZE = 6;
const FETCH_SIZE = 100;
type CatalogProduct = Product & { image_url?: string | null };

async function loadPages<T>(load: (page: number) => Promise<{ data: T[]; meta: { total_pages?: number } }>, active: () => boolean) {
  const first = await load(1);
  const rows = [...first.data];
  for (let page = 2; active() && page <= (first.meta.total_pages ?? 1); page++) {
    rows.push(...(await load(page)).data);
  }
  return rows;
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function ProductPhoto({ product }: { product: CatalogProduct }) {
  return <span className={styles.photo}>
    {product.image_url
      ? <Image src={product.image_url} alt="" width={150} height={125} unoptimized />
      : <OwnerIcon name="shirt" />}
  </span>;
}

export default function AdminProductosPage() {
  const user = useAdmin();
  const canEdit = user.permissions.includes("catalog:write");
  const canDelete = canEdit && (user.roles.includes("DUENO") || user.roles.includes("ADMIN"));
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [view, setView] = useState<"list" | "grid">("list");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [deleting, setDeleting] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      loadPages<CatalogProduct>(page => catalogApi.listProducts({ page, page_size: FETCH_SIZE }), () => active),
      loadPages(page => catalogApi.listCategories({ page, page_size: FETCH_SIZE }), () => active),
    ]).then(([nextProducts, nextCategories]) => {
      if (!active) return;
      setProducts(nextProducts);
      setCategories(nextCategories);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof ApiClientError ? cause.message : "No se pudo cargar el catálogo.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refresh]);

  const activeCount = products.filter(product => product.is_active).length;
  const metrics = [
    { label: "Productos registrados", count: products.length, icon: "box", tone: styles.purple },
    { label: "Productos activos", count: activeCount, icon: "shirt", tone: styles.green },
    { label: "Productos inactivos", count: products.length - activeCount, icon: "pause", tone: styles.orange },
    { label: "Categorías", count: categories.length, icon: "layers", tone: styles.blue, href: "/admin/categorias" },
  ];
  const categoryNames = new Map(categories.map(item => [item.id, item.name]));
  const term = normalize(search);
  const filtered = products.filter(product =>
    (!status || product.is_active === (status === "active")) &&
    (!category || String(product.category_id) === category) &&
    normalize(`${product.name} ${product.sku}`).includes(term)
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const offset = (currentPage - 1) * PAGE_SIZE;
  const rows = filtered.slice(offset, offset + PAGE_SIZE);
  const pageNumbers = Array.from({ length: pageCount }, (_, index) => index + 1)
    .filter(number => number === 1 || number === pageCount || Math.abs(number - currentPage) <= 1);

  function resetPage() {
    setPage(1);
    setSelected(new Set());
  }

  function toggle(ids: number[], checked: boolean) {
    setSelected(previous => {
      const next = new Set(previous);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  async function remove(product: CatalogProduct) {
    if (!canDelete || deleting !== null || !window.confirm(`¿Eliminar «${product.name}» del catálogo? Esta acción es permanente.`)) return;
    setDeleting(product.id);
    setActionError("");
    try {
      await catalogApi.deleteProduct(product.id);
      setProducts(previous => previous.filter(item => item.id !== product.id));
      toggle([product.id], false);
    } catch (cause) {
      setActionError(cause instanceof ApiClientError ? cause.message : "No se pudo eliminar el producto.");
    } finally {
      setDeleting(null);
    }
  }

  function categoryBadge(product: CatalogProduct) {
    const name = categoryNames.get(product.category_id ?? 0);
    return <span className={styles.badge}><OwnerIcon name="layers" />{name?.split(" · ")[0] ?? "Sin categoría"}</span>;
  }

  function statusBadge(product: CatalogProduct) {
    return <span className={product.is_active ? styles.active : styles.inactive}>{product.is_active ? "✓ Activo" : "Ⅱ Inactivo"}</span>;
  }

  function actions(product: CatalogProduct) {
    return <div className={styles.actions}>
      <Link href={`/admin/etiquetas?producto=${product.id}`}>Etiquetas</Link>
      <Link href={`/admin/productos/${product.id}`}>Editar</Link>
      {canDelete && <button className={styles.remove} type="button" disabled={deleting !== null} title="Eliminar producto" aria-label={`Eliminar ${product.name}`} onClick={() => void remove(product)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6" /></svg>
      </button>}
    </div>;
  }

  return <div className={styles.page}>
    <header className={styles.hero}>
      <nav className={styles.breadcrumb} aria-label="Ruta de productos"><Link href="/admin">Panel de Gestión</Link><span aria-hidden="true">›</span><strong aria-current="page">Productos</strong></nav>
      <Image className={styles.heroPhoto} src="/products/floating/polera-osito.webp" alt="" width={210} height={210} />
      <h1>Productos</h1>
      <p>Gestiona tu catálogo, edita sus datos y controla su disponibilidad.</p>
      <div className={styles.metrics}>
        {metrics.map(metric => {
          const className = `${styles.metric} ${metric.tone}`;
          const content = <>
          <span className={styles.metricIcon}>{metric.icon === "pause" ? <span aria-hidden="true">Ⅱ</span> : <OwnerIcon name={metric.icon} />}</span>
          <div><b>{loading || error ? "—" : metric.count.toLocaleString("es-PE")}</b><span>{metric.label}</span></div>
          </>;
          return metric.href
            ? <Link className={`${className} hover:ring-2 hover:ring-purple-300`} key={metric.label} href={metric.href}>
                {content}<span className="ml-auto" aria-hidden="true">→</span>
              </Link>
            : <div className={className} key={metric.label}>{content}</div>;
        })}
      </div>
    </header>
    <section className={styles.panel} aria-label="Listado de productos" aria-busy={loading}>
      <div className={styles.toolbar}>
        <label className={styles.search}><OwnerIcon name="search" />
          <input aria-label="Buscar por nombre o SKU" type="search" value={search} onChange={event => { setSearch(event.target.value); resetPage(); }} placeholder="Buscar por nombre o SKU…" />
        </label>
        <select aria-label="Estado" value={status} onChange={event => { setStatus(event.target.value); resetPage(); }}>
          <option value="">Todos los estados</option><option value="active">Activos</option><option value="inactive">Inactivos</option>
        </select>
        <select aria-label="Categoría" value={category} onChange={event => { setCategory(event.target.value); resetPage(); }}>
          <option value="">Todas las categorías</option>
          {categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <div className={styles.views} role="group" aria-label="Vista de productos">
          <button type="button" aria-label="Cuadrícula" aria-pressed={view === "grid"} onClick={() => setView("grid")}>⊞</button>
          <button type="button" aria-label="Lista" aria-pressed={view === "list"} onClick={() => setView("list")}>☷</button>
        </div>
        {canEdit && <Link className={styles.primary} href="/admin/productos/nuevo">＋ Nuevo producto</Link>}
      </div>
      {actionError && <p className={styles.error} role="alert">{actionError}</p>}
      {error ? <p className={styles.error} role="alert">{error} <button type="button" onClick={() => setRefresh(value => value + 1)}>Reintentar</button></p>
        : loading ? <p className={styles.empty} role="status">Cargando productos…</p>
        : rows.length === 0 ? <p className={styles.empty}>No hay productos que coincidan.</p>
        : view === "list" ? <div className={styles.tableScroll}>
          <table className={styles.table}>
            <thead><tr>
              <th scope="col"><input type="checkbox" aria-label="Seleccionar productos de esta página" checked={rows.every(product => selected.has(product.id))} onChange={event => toggle(rows.map(product => product.id), event.target.checked)} /></th>
              <th scope="col">SKU</th><th scope="col">Producto</th><th scope="col">Categoría</th><th scope="col">Estado</th><th scope="col">Acciones</th>
            </tr></thead>
            <tbody>{rows.map(product => <tr key={product.id}>
              <td><input type="checkbox" aria-label={`Seleccionar ${product.name}`} checked={selected.has(product.id)} onChange={event => toggle([product.id], event.target.checked)} /></td>
              <td><span className={styles.badge}>{product.sku}</span></td>
              <td><Link className={styles.product} href={`/admin/productos/${product.id}`}><ProductPhoto product={product} /><strong>{product.name}</strong></Link></td>
              <td>{categoryBadge(product)}</td><td>{statusBadge(product)}</td><td>{actions(product)}</td>
            </tr>)}</tbody>
          </table>
        </div> : <div className={styles.grid}>{rows.map(product => <article key={product.id}>
          <Link className={styles.gridProduct} href={`/admin/productos/${product.id}`}><ProductPhoto product={product} /><strong>{product.name}</strong></Link>
          <span className={styles.badge}>{product.sku}</span>
          <div className={styles.tags}>{categoryBadge(product)}{statusBadge(product)}</div>
          {actions(product)}
        </article>)}</div>}
      {!error && !loading && <footer className={styles.pagination}>
        <span role="status">{selected.size > 0 && view === "list" ? `${selected.size} seleccionados` : rows.length ? `Mostrando ${offset + 1}–${offset + rows.length} de ${filtered.length} productos` : "0 productos"}</span>
        {pageCount > 1 && <nav aria-label="Páginas de productos">
          <button type="button" aria-label="Anterior" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>‹</button>
          {pageNumbers.map((number, index) => <span key={number}>
            {index > 0 && number > pageNumbers[index - 1] + 1 && <span aria-hidden="true">…</span>}
            <button type="button" aria-label={`Página ${number}`} aria-current={number === currentPage ? "page" : undefined} onClick={() => setPage(number)}>{number}</button>
          </span>)}
          <button type="button" aria-label="Siguiente" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>›</button>
        </nav>}
      </footer>}
    </section>
  </div>;
}
