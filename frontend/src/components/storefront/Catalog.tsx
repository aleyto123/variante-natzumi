"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { COLOR_LABELS, ProductCard, type DisplayProduct } from "./Storefront";
import styles from "./Storefront.module.css";
import catalogStyles from "./Catalog.module.css";

type Gender = "all" | "girls" | "boys";
type CatalogProps = {
  products: DisplayProduct[]; loading: boolean; error: string; initialGender: Gender;
  query: string; onClearQuery: () => void; favorites: string[];
  onFavorite: (id: string) => void;
  onAdd: (product: DisplayProduct, size: number, color: string) => void;
};

// Selección editorial de las diez prendas actuales; no representa ventas reales.
const DISPLAY_ORDER = ["vestido-mariposa", "polo-good-vibes", "casaca-sweet-girl", "vestido-flores", "polera-osito", "polo-dinosaurio", "conjunto-tiburon", "polo-gamer", "pantalon-cargo", "polera-dinosaurio"];
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function FilterIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z" /></svg>;
}

export default function Catalog({ products, loading, error, initialGender, query, onClearQuery, favorites, onFavorite, onAdd }: CatalogProps) {
  const router = useRouter();
  const [gender, setGender] = useState<Gender>(initialGender);
  const [categories, setCategories] = useState<string[]>([]);
  const [size, setSize] = useState<number | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(100);
  const [sort, setSort] = useState("featured");
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => { setGender(initialGender); setCategories([]); setColor(null); }, [initialGender]);
  const collectionProducts = useMemo(() => products.filter(product => gender === "all" || product.collection === gender), [products, gender]);
  const categoryOptions = Array.from(new Set(collectionProducts.map(product => product.category)));
  const colorOptions = Array.from(new Set(collectionProducts.flatMap(product => product.colors)));
  const sizeOptions = Array.from(new Set(collectionProducts.flatMap(product => product.sizes))).sort((a, b) => a - b);

  function changeGender(next: Gender) {
    setGender(next); setCategories([]); setColor(null);
    const params = new URLSearchParams();
    if (next !== "all") params.set("genero", next);
    if (query) params.set("buscar", query);
    router.replace(`/catalogo${params.size ? `?${params}` : ""}`, { scroll: false });
  }
  function clearFilters() {
    setCategories([]); setSize(null); setColor(null); setMinPrice(0); setMaxPrice(100);
    onClearQuery();
    router.replace(`/catalogo${gender === "all" ? "" : `?genero=${gender}`}`, { scroll: false });
  }
  function clearSearch() {
    onClearQuery();
    router.replace(`/catalogo${gender === "all" ? "" : `?genero=${gender}`}`, { scroll: false });
  }
  function applyFilters() {
    setFiltersOpen(false);
    document.getElementById("catalog-results")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  const filtered = useMemo(() => collectionProducts.filter(product =>
    (categories.length === 0 || categories.includes(product.category)) &&
    (size === null || product.sizes.includes(size)) &&
    (color === null || product.colors.includes(color)) &&
    Number(product.price) >= minPrice && Number(product.price) <= maxPrice &&
    normalize(`${product.name} ${product.category} ${product.collection === "girls" ? "niñas natzumi" : "niños mathias"}`).includes(normalize(query))
  ).sort((a, b) => {
    if (sort === "price-asc") return Number(a.price) - Number(b.price);
    if (sort === "price-desc") return Number(b.price) - Number(a.price);
    if (sort === "name") return a.name.localeCompare(b.name, "es");
    const rank = (id: string) => { const index = DISPLAY_ORDER.indexOf(id); return index < 0 ? DISPLAY_ORDER.length : index; };
    return rank(a.id) - rank(b.id);
  }), [collectionProducts, categories, size, color, minPrice, maxPrice, query, sort]);

  const hasFilters = categories.length > 0 || size !== null || color !== null || minPrice > 0 || maxPrice < 100 || query.length > 0;
  const collectionName = gender === "girls" ? "Niñas (Natzumi)" : gender === "boys" ? "Niños (Mathias)" : "Catálogo";
  const heading = categories.length === 1 ? categories[0] : "Todas las prendas";
  const bannerImage = gender === "boys" ? "polera-dinosaurio.webp" : "vestido-mariposa.webp";

  return <main id="contenido" className={`${catalogStyles.page} ${gender === "boys" ? catalogStyles.boys : ""}`}>
    <div className={catalogStyles.container}>
      <nav className={catalogStyles.breadcrumb} aria-label="Ruta de navegación"><Link href="/">Inicio</Link><span aria-hidden="true">›</span><span aria-current="page">{collectionName}</span></nav>
      <div className={catalogStyles.layout}>
        <button className={catalogStyles.mobileToggle} aria-expanded={filtersOpen} aria-controls="catalog-filters" onClick={() => setFiltersOpen(!filtersOpen)}><FilterIcon />{filtersOpen ? "Ocultar filtros" : "Filtrar productos"}{hasFilters ? " · Activos" : ""}</button>
        <aside id="catalog-filters" className={`${catalogStyles.filters} ${filtersOpen ? catalogStyles.filtersOpen : ""}`} aria-label="Filtros del catálogo">
          <h2><FilterIcon />Filtros</h2>
          <label className={catalogStyles.collectionSelect}>Colección<select value={gender} onChange={event => changeGender(event.target.value as Gender)}><option value="all">Todas las prendas</option><option value="girls">Niñas (Natzumi)</option><option value="boys">Niños (Mathias)</option></select></label>
          <details className={catalogStyles.filterGroup} open><summary>Categoría</summary><div className={catalogStyles.categories}>
            {categoryOptions.map(name => <label key={name}><input type="checkbox" checked={categories.includes(name)} onChange={event => { const checked = event.target.checked; setCategories(previous => checked ? [...previous, name] : previous.filter(item => item !== name)); }} /><span>{name} <small>({collectionProducts.filter(product => product.category === name).length})</small></span></label>)}
          </div></details>
          <details className={catalogStyles.filterGroup} open><summary>Talla</summary><div className={catalogStyles.sizeOptions}>{sizeOptions.map(value => <button type="button" key={value} aria-pressed={size === value} aria-label={`Filtrar por talla ${value}`} onClick={() => setSize(size === value ? null : value)}>{value}</button>)}</div></details>
          <details className={catalogStyles.filterGroup} open><summary>Color</summary><div className={catalogStyles.colorOptions}>{colorOptions.map(value => <button key={value} type="button" style={{ backgroundColor: value }} title={COLOR_LABELS[value] ?? value} aria-label={`Filtrar por color ${COLOR_LABELS[value] ?? value}`} aria-pressed={color === value} onClick={() => setColor(color === value ? null : value)} />)}</div></details>
          <details className={catalogStyles.filterGroup} open><summary>Precio</summary>
            <div className={catalogStyles.priceRange} style={{ "--range-start": `${minPrice}%`, "--range-end": `${maxPrice}%` } as CSSProperties}>
              <input type="range" min="0" max="100" step="1" value={minPrice} aria-label="Precio mínimo en soles" aria-valuetext={`Desde S/ ${minPrice}`} onChange={event => setMinPrice(Math.min(Number(event.target.value), maxPrice - 1))} />
              <input type="range" min="0" max="100" step="1" value={maxPrice} aria-label="Precio máximo en soles" aria-valuetext={`Hasta S/ ${maxPrice}`} onChange={event => setMaxPrice(Math.max(Number(event.target.value), minPrice + 1))} />
            </div>
            <p className={catalogStyles.priceLabels}><span>S/ {minPrice.toFixed(2)}</span><span aria-hidden="true">—</span><span>S/ {maxPrice.toFixed(2)}</span></p>
          </details>
          <button className={catalogStyles.applyButton} onClick={applyFilters}><FilterIcon />Aplicar filtros</button>
          <button className={catalogStyles.clearButton} onClick={clearFilters}><span aria-hidden="true">↻</span>Limpiar filtros</button>
        </aside>
        <div className={catalogStyles.content}>
          <section className={catalogStyles.banner} aria-labelledby="catalog-title">
            <div className={catalogStyles.bannerCopy}><p>{gender === "all" ? "Natzumi & Mathias" : `Colección ${gender === "girls" ? "Niñas" : "Niños"}`}</p><h1 id="catalog-title">{gender === "all" ? <>Prendas para <span>cada aventura</span></> : <>Ropa para <span>{gender === "girls" ? "Niñas" : "Niños"}</span></>}</h1><p>{gender === "girls" ? "Vestidos, conjuntos, polos y casacas" : gender === "boys" ? "Poleras, conjuntos, polos y pantalones" : "Estilo, calidad y comodidad para niñas y niños"} · Tallas 4–12</p></div>
            <div className={catalogStyles.bannerArt} aria-hidden="true"><span className={catalogStyles.halo} /><span className={catalogStyles.cloud} /><span className={catalogStyles.cloudTwo} /><svg className={catalogStyles.crown} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 15 10 9 8-17 8 17 10-9-5 24H11L6 15Z" /><circle cx="6" cy="12" r="2" /><circle cx="24" cy="5" r="2" /><circle cx="42" cy="12" r="2" /></svg><span className={catalogStyles.heart}>♡</span><Image src={`/products/floating/${bannerImage}`} alt="" fill sizes="(max-width: 700px) 150px, 280px" priority /></div>
          </section>
          <section id="catalog-results" className={catalogStyles.results} aria-label="Productos del catálogo">
            <div className={catalogStyles.resultHeading}><div><h2>{heading}</h2><p role="status">{loading ? "Cargando catálogo…" : error ? "Catálogo no disponible" : `(${filtered.length} ${filtered.length === 1 ? "producto" : "productos"})`}</p></div><label>Ordenar por:<select value={sort} onChange={event => setSort(event.target.value)}><option value="featured">Recomendados</option><option value="price-asc">Precio: menor a mayor</option><option value="price-desc">Precio: mayor a menor</option><option value="name">Nombre: A–Z</option></select></label></div>
            {error && <p className={catalogStyles.error} role="alert">{error}</p>}
            {query && <p className={catalogStyles.query}>Resultados para “{query}” <button onClick={clearSearch}>Quitar búsqueda</button></p>}
            {!loading && !error && (filtered.length ? <div className={catalogStyles.grid}>{filtered.map(product => <ProductCard key={product.id} product={product} compact filterSize={size} filterColor={color} favorite={favorites.includes(product.id)} onFavorite={() => onFavorite(product.id)} onAdd={(selectedSize, selectedColor) => onAdd(product, selectedSize, selectedColor)} />)}</div> : <div className={styles.catalogEmpty}><h2>No hay prendas con estos filtros</h2><p>Prueba con otra talla, color o precio.</p><button className={`${styles.button} ${styles.pinkButton}`} onClick={clearFilters}>Limpiar filtros</button></div>)}
          </section>
        </div>
      </div>
    </div>
  </main>;
}