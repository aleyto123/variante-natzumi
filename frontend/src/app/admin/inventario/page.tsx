"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { inventoryApi, ApiClientError } from "@/lib/api";
import { useAdmin } from "@/components/admin/AdminSession";
import OwnerIcon from "@/components/admin/OwnerIcon";
import type { InventoryRead, InventoryVariant } from "@/types";
import styles from "./Inventory.module.css";

const PAGE_SIZE = 5;
const FETCH_SIZE = 100;
const LOW_STOCK = 3;
const PRIMARY_CATEGORIES = ["Polos", "Conjuntos", "Vestidos", "Pantalones"];
const COLORS: Record<string, string> = {
  rosa: "#ed8fb0", lila: "#b58bdf", azul: "#6598d6", "azul marino": "#223d77",
  blanco: "#fff", negro: "#312b40", amarillo: "#f5cf57", verde: "#7cab80", beige: "#dcc8aa",
};
const dateFormat = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Lima",
});

type Balance = InventoryRead & {
  variant: (InventoryVariant & { category_name?: string | null }) | null;
};

function categoryOf(item: Balance) {
  return item.variant?.category_name?.split(" · ")[0] || "Sin categoría";
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export default function AdminInventarioPage() {
  const user = useAdmin();
  const [items, setItems] = useState<Balance[]>([]);
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [stock, setStock] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const first = await inventoryApi.listInventory({ page: 1, page_size: FETCH_SIZE });
        const rows: Balance[] = [...first.data];
        for (let next = 2; active && next <= (first.meta.total_pages ?? 1); next++) {
          const result = await inventoryApi.listInventory({ page: next, page_size: FETCH_SIZE });
          rows.push(...result.data);
        }
        if (active) setItems(rows);
      } catch (cause) {
        if (active) setError(cause instanceof ApiClientError ? cause.message : "No se pudo cargar el inventario.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [refresh]);

  const stats = useMemo(() => {
    const products = new Set<number>();
    let units = 0;
    let low = 0;
    let updated = 0;
    for (const row of items) {
      if (row.variant) products.add(row.variant.product_id);
      units += row.quantity;
      if (row.quantity <= LOW_STOCK) low++;
      updated = Math.max(updated, new Date(row.updated_at).getTime());
    }
    return { products: products.size, units, low, updated };
  }, [items]);
  const categories = [...new Set(items.map(categoryOf))].sort((a, b) => a.localeCompare(b, "es"));
  const mainCategories = PRIMARY_CATEGORIES.filter(value => categories.includes(value));
  const extraCategories = categories.filter(value => !mainCategories.includes(value));
  const query = normalize(search);
  const filtered = items.filter(row => {
    if (category && categoryOf(row) !== category) return false;
    if (stock === "low" && row.quantity > LOW_STOCK) return false;
    if (stock === "empty" && row.quantity !== 0) return false;
    const variant = row.variant;
    return normalize([variant?.product_name, variant?.sku, variant?.barcode, variant?.size, variant?.color, categoryOf(row)].join(" ")).includes(query);
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const firstIndex = (currentPage - 1) * PAGE_SIZE;
  const rows = loading || error ? [] : filtered.slice(firstIndex, firstIndex + PAGE_SIZE);
  const allChecked = rows.length > 0 && rows.every(row => selected.has(row.variant_id));
  const pageNumbers = Array.from({ length: pageCount }, (_, index) => index + 1)
    .filter(number => number === 1 || number === pageCount || Math.abs(number - currentPage) <= 2);
  const selectedRows = filtered.filter(row => selected.has(row.variant_id));

  function selectCategory(value: string) {
    setCategory(value);
    setPage(1);
    setSelected(new Set());
  }

  function toggleRows(ids: number[], checked: boolean) {
    setSelected(previous => {
      const next = new Set(previous);
      ids.forEach(id => checked ? next.add(id) : next.delete(id));
      return next;
    });
  }

  const metrics = [
    { label: "Total de productos", value: stats.products.toLocaleString("es-PE"), icon: "box", tone: styles.purple },
    { label: "Unidades en stock", value: stats.units.toLocaleString("es-PE"), icon: "layers", tone: styles.green },
    { label: "Stock bajo", value: stats.low.toLocaleString("es-PE"), icon: "cart", tone: styles.orange, detail: "Variantes con 3 unidades o menos" },
    { label: "Última actualización", value: stats.updated ? dateFormat.format(stats.updated) : "—", icon: "clock", tone: styles.blue },
  ];

  return <div className={styles.page}>
    <section className={styles.hero} aria-labelledby="inventory-title">
      <nav className={styles.breadcrumb} aria-label="Ruta de inventario"><Link href="/admin">Panel de Gestión</Link><span aria-hidden="true">›</span><strong aria-current="page">Inventario</strong></nav>
      <Image className={styles.heroPhoto} src="/products/floating/polera-osito.webp" alt="" width={220} height={220} />
      <h1 id="inventory-title">Inventario</h1>
      <p>Gestiona tus prendas, tallas y colores.</p>
      <div className={styles.metrics}>
        {metrics.map(metric => <div key={metric.label} className={`${styles.metric} ${metric.tone}`}>
          <span className={styles.metricIcon}>{metric.icon === "clock" ? <span aria-hidden="true">↻</span> : <OwnerIcon name={metric.icon} />}</span>
          <div><strong>{metric.label}</strong><b>{loading || error ? "—" : metric.value}</b>{metric.detail && <small>{metric.detail}</small>}</div>
        </div>)}
      </div>
    </section>

    <div className={styles.toolbar}>
      <div className={styles.tabs} role="group" aria-label="Categoría de inventario">
        {["", ...mainCategories].map(value => <button key={value} type="button" aria-pressed={category === value} onClick={() => selectCategory(value)}>
          <OwnerIcon name={value ? "shirt" : "layers"} />{value || "Todos"}
        </button>)}
        {extraCategories.length > 0 && <select aria-label="Más categorías" value={extraCategories.includes(category) ? category : ""} onChange={event => selectCategory(event.target.value)}>
          <option value="" disabled>Más</option>
          {extraCategories.map(value => <option key={value}>{value}</option>)}
        </select>}
      </div>
      <div className={styles.actions}>
        <Link href="/admin/inventario/movimientos">Movimientos</Link>
        <button type="button" aria-expanded={filtersOpen} aria-controls="inventory-filters" onClick={() => setFiltersOpen(open => !open)}>Filtros{query || stock !== "all" ? " •" : ""}</button>
        {user.permissions.includes("catalog:write") && <Link className={styles.primary} href="/admin/productos/nuevo"><span aria-hidden="true">＋</span> Nuevo producto</Link>}
      </div>
    </div>

    {filtersOpen && <div className={styles.filters} id="inventory-filters">
      <label>Buscar producto o variante<input value={search} onChange={event => { setSearch(event.target.value); setPage(1); setSelected(new Set()); }} placeholder="Nombre, código, talla o color" /></label>
      <label>Disponibilidad<select value={stock} onChange={event => { setStock(event.target.value); setPage(1); setSelected(new Set()); }}>
        <option value="all">Todo el stock</option><option value="low">Stock bajo</option><option value="empty">Sin stock</option>
      </select></label>
      <button type="button" onClick={() => { setSearch(""); setStock("all"); selectCategory(""); }}>Limpiar filtros</button>
    </div>}
    {error && <div className={styles.error} role="alert">{error} <button type="button" onClick={() => setRefresh(value => value + 1)}>Reintentar</button></div>}

    <section className={styles.panel} aria-label="Saldos por variante" aria-busy={loading}>
      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <thead><tr>
            <th scope="col"><input type="checkbox" aria-label="Seleccionar variantes de esta página" checked={allChecked} disabled={!rows.length} onChange={event => toggleRows(rows.map(row => row.variant_id), event.target.checked)} /></th>
            <th scope="col">Producto</th><th scope="col">Talla / Color</th><th scope="col">Stock</th><th scope="col">Actualizado</th><th scope="col">Acciones</th>
          </tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className={styles.empty}>{loading ? "Cargando inventario…" : error ? "Inventario no disponible." : "No hay variantes que coincidan."}</td></tr>}
            {rows.map(row => {
              const variant = row.variant;
              const name = variant?.product_name ?? "Prenda no disponible";
              const detail = `/admin/inventario/variante/${row.variant_id}`;
              return <tr key={row.variant_id}>
                <td><input type="checkbox" aria-label={`Seleccionar ${name}, variante ${row.variant_id}`} checked={selected.has(row.variant_id)} onChange={event => toggleRows([row.variant_id], event.target.checked)} /></td>
                <td><Link className={styles.product} href={detail}>
                  <span className={styles.photo}>{variant?.image_url ? <Image src={variant.image_url} alt="" width={68} height={56} unoptimized /> : <OwnerIcon name="shirt" />}</span>
                  <strong>{name}</strong><small>{variant?.is_active === false ? "Inactiva" : "Variante"}</small>
                </Link></td>
                <td>{variant ? <><span className={styles.size}>T{variant.size}</span><span className={styles.color}><i style={{ background: COLORS[normalize(variant.color)] ?? "#eadff2" }} />{variant.color}</span></> : "—"}</td>
                <td><span className={`${styles.stock} ${row.quantity <= LOW_STOCK ? styles.low : ""}`}><OwnerIcon name="box" />{row.quantity} {row.quantity === 1 ? "unidad" : "unidades"}</span></td>
                <td><time dateTime={row.updated_at}>{dateFormat.format(new Date(row.updated_at))}</time></td>
                <td><div className={styles.rowActions}>
                  <Link href={detail} aria-label={`Ver variante de ${name}`} title="Ver variante"><OwnerIcon name="search" /></Link>
                  {user.permissions.includes("inventory:write") && <Link href={`/admin/inventario/ajuste/${row.variant_id}`} aria-label={`Ajustar stock de ${name}, talla ${variant?.size ?? ""}`} title="Ajustar stock"><span aria-hidden="true">✎</span></Link>}
                </div></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      <footer className={styles.pagination}>
        <span role="status">{selectedRows.length > 0
          ? `${selectedRows.length} seleccionadas · ${selectedRows.reduce((total, row) => total + row.quantity, 0)} unidades`
          : rows.length > 0 ? `Mostrando ${firstIndex + 1}–${firstIndex + rows.length} de ${filtered.length} variantes` : "0 variantes visibles"}</span>
        <nav aria-label="Páginas de inventario">
          <button type="button" aria-label="Anterior" disabled={currentPage === 1 || loading} onClick={() => setPage(currentPage - 1)}>‹</button>
          {pageNumbers.map((number, index) => <span key={number}>
            {index > 0 && number > pageNumbers[index - 1] + 1 && <span aria-hidden="true">…</span>}
            <button type="button" aria-label={`Página ${number}`} aria-current={number === currentPage ? "page" : undefined} disabled={loading} onClick={() => setPage(number)}>{number}</button>
          </span>)}
          <button type="button" aria-label="Siguiente" disabled={currentPage >= pageCount || loading} onClick={() => setPage(currentPage + 1)}>›</button>
        </nav>
      </footer>
    </section>
  </div>;
}
