"use client";

import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from "react";
import styles from "./Storefront.module.css";
import homeStyles from "./Home.module.css";
import HeroScene from "./HeroScene";
import StoreFooter from "./StoreFooter";
import accountStyles from "./Account.module.css";
import Nami from "./Nami";
import {productImage} from "@/lib/product-images";
const ProductDetail = dynamic(() => import("./ProductDetail"));
import {api} from "@/lib/api";
import type {ShopProduct,ShopVariant} from "@/lib/operations";
import {useSession,isStaff} from "@/lib/session";
const Account = dynamic(() => import("./Account"));

// Contenido de la portada proporcionado por el dueño. No sustituye el catálogo
// ni el cálculo de precios, disponibilidad o pedidos de la API.
type Collection = "girls" | "boys";
export type DisplayProduct = {
  databaseId?:number; description?:string|null; imageUrl?:string|null; id: string; name: string; price: string; previous?: string; badge?: string;
  variants?: ShopVariant[]; collection: Collection; category: string; image: string; colors: string[]; sizes: number[];
};
export type Selection = { productId: string; size: number; color: string; quantity: number; selected?: boolean };
const Cart = dynamic(() => import("./Cart"));
const Catalog = dynamic(() => import("./Catalog"));
const Shipping = dynamic(() => import("./Shipping"));
const Contact = dynamic(() => import("./Contact"));
const SIZES = [4, 6, 8, 10, 12];
export const COLOR_LABELS: Record<string, string> = { "#ff9ecb": "Rosa", "#b980ff": "Lila", "#fff7fc": "Blanco rosado", "#ffc5d9": "Rosa chicle", "#de78fa": "Violeta", "#eda6ff": "Lavanda", "#ffffff": "Blanco", "#aa4cff": "Morado", "#22c55e": "Verde", "#64748b": "Gris azulado", "#60a5fa": "Celeste", "#2544b8": "Azul", "#0ea5e9": "Turquesa", "#111827": "Negro", "#9ca3af": "Gris", "#1e3a5f": "Azul marino", "#92400e": "Marrón", "#2563eb": "Azul rey", "#ef233c": "Rojo", "#f9c8e6": "Rosa pastel", "#aee5ff": "Celeste claro", "#16a34a": "Verde bosque", "#f97316": "Naranja", "#80d7fa": "Celeste cielo" };
const MEASUREMENTS = [
  [4, "3-4 años", "56 cm", "53 cm", "98-104 cm"],
  [6, "5-6 años", "60 cm", "56 cm", "110-116 cm"],
  [8, "7-8 años", "64 cm", "59 cm", "122-128 cm"],
  [10, "9-10 años", "68 cm", "62 cm", "132-140 cm"],
  [12, "11-12 años", "72 cm", "65 cm", "145-152 cm"],
];
const CONTACT = "https://wa.me/51987654321";
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Icon({ name }: { name: "heart" | "cart" | "search" | "whatsapp" | "close" | "arrow" }) {
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "heart" && <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />}
    {name === "cart" && <><path d="m3 3 2 1 3 12h11l3-10H6" /><circle cx="9" cy="21" r="1" /><circle cx="18" cy="21" r="1" /></>}
    {name === "search" && <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></>}
    {name === "whatsapp" && <><path d="M20.5 11.7a8.5 8.5 0 0 1-12.7 7.4L3 20.5l1.4-4.7a8.5 8.5 0 1 1 16.1-4.1Z" /><path d="M8 7.5c0 4 4.5 8.5 8.5 8.5l1-2.5-3-1-1 1c-1.5-.7-2.8-2-3.5-3.5l1-1-1-2.5-2 .5Z" /></>}
    {name === "close" && <path d="m6 6 12 12M18 6 6 18" />}
    {name === "arrow" && <path d="M4 12h15m-6-6 6 6-6 6" />}
  </svg>;
}

function BenefitIcon({ index }: { index: number }) {
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {index === 0 && <><path d="M2 4h12v13H2zM14 9h4l4 5v3h-8" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>}
    {index === 1 && <><rect x="4" y="10" width="16" height="12" rx="3" /><path d="M8 10V6a4 4 0 0 1 8 0v4" /></>}
    {index === 2 && <><circle cx="12" cy="9" r="7" /><circle cx="12" cy="9" r="4" /><path d="m7 15-2 7 5-2 2 2 2-2 5 2-2-7" /></>}
    {index === 3 && <><path d="M3 15v-3a9 9 0 0 1 18 0v5a4 4 0 0 1-4 4h-3" /><rect x="2" y="11" width="4" height="8" rx="2" /><rect x="18" y="11" width="4" height="8" rx="2" /></>}
  </svg>;
}

function Brand({ footer = false }: { footer?: boolean }) {
  return <Link href="/#inicio" className={`${styles.brand} ${footer ? styles.footerBrand : ""}`} aria-label="Natzumi y Mathias, inicio">
    <span className={`${styles.brandMark} shrink-0`} aria-hidden="true"><Image src="/icon.png" alt="" width={37} height={37} className="size-full rounded-full" unoptimized /></span>
    <span><strong>Natzumi &amp; Mathias</strong>{!footer && <small>ROPA INFANTIL</small>}</span>
  </Link>;
}

export function ProductCard({ product, favorite, onFavorite, onAdd, compact = false, filterSize = null, filterColor = null }: {
  product: DisplayProduct; favorite: boolean; onFavorite: () => void;
  onAdd: (size: number, color: string) => void;
  compact?: boolean; filterSize?: number | null; filterColor?: string | null;
}) {
  const [size, setSize] = useState(product.sizes[0]);
  const [color, setColor] = useState(product.colors[0]);
  const selectedVariant=product.variants?.find(v=>v.size===String(size) && v.color===(COLOR_LABELS[color]??color));
  const girls = product.collection === "girls";
  useEffect(() => {
    if (filterSize !== null && product.sizes.includes(filterSize)) setSize(filterSize);
  }, [filterSize, product.sizes]);
  useEffect(() => {
    if (filterColor !== null && product.colors.includes(filterColor)) setColor(filterColor);
  }, [filterColor, product.colors]);
  const saving = product.previous ? Math.round((1 - Number(product.price) / Number(product.previous)) * 100) : 0;
  return <article className={`${styles.product} ${girls ? styles.girlCard : styles.boyCard} ${compact ? styles.catalogProduct : homeStyles.productCard}`}>
    <div className={styles.productImage}>
      <Link href={`/catalogo/${encodeURIComponent(product.id)}`} aria-label={`Ver ${product.name}`}><Image src={productImage(product)} unoptimized={!!product.imageUrl} alt={product.name} fill sizes="(max-width: 600px) 90vw, (max-width: 1000px) 45vw, 310px" /></Link>
      {product.badge && <span className={styles.badge}>{product.badge}</span>}
      {compact && saving > 0 && <span className={styles.catalogSaving}>-{saving}%</span>}
      <button className={`${styles.favoriteButton} ${favorite ? styles.favorited : ""} ${compact && saving > 0 ? styles.belowSaving : ""}`} onClick={onFavorite} aria-label={`${favorite ? "Quitar de" : "Añadir a"} favoritos: ${product.name}`} aria-pressed={favorite}><Icon name="heart" /></button>
    </div>
    <div className={styles.productInfo}>
      <h3><Link href={`/catalogo/${encodeURIComponent(product.id)}`}>{product.name}</Link></h3>
      {compact ? <p className={styles.catalogProductCategory}>{product.category} · {girls ? "Natzumi" : "Mathias"}</p> : <p className={homeStyles.cardCategory}>{product.category} · {girls ? "Natzumi" : "Mathias"}</p>}
      <p className={`${styles.price} ${!compact ? homeStyles.cardPrice : ""}`}>S/ {selectedVariant?.price??product.price} {product.previous && <del>S/ {product.previous}</del>}</p>
      {(!compact || product.colors.length > 1) && <fieldset className={`${styles.swatches} ${!compact ? homeStyles.cardSwatches : ""}`}><legend className={styles.srOnly}>Color de {product.name}</legend>
        {product.colors.map((item) => <button key={item} type="button" style={{ backgroundColor: item }} onClick={() => setColor(item)} aria-label={COLOR_LABELS[item] ?? item} aria-pressed={color === item} className={color === item ? styles.chosenColor : ""} />)}
      </fieldset>}
      <fieldset className={`${styles.sizes} ${!compact ? homeStyles.cardSizes : ""}`}><legend className={compact ? styles.catalogSizeLegend : undefined}>Tallas:</legend>
        {product.sizes.map(item => <button key={item} type="button" onClick={() => setSize(item)} aria-pressed={size === item} className={size === item ? styles.chosenSize : ""}>{item}</button>)}
      </fieldset>
      <button disabled={Boolean(product.variants && !selectedVariant)} className={`${styles.addButton} ${!compact ? homeStyles.cartButton : ""}`} onClick={() => onAdd(size, color)}><Icon name="cart" /><span>Agregar al carrito</span></button>
    </div>
  </article>;
}

export default function Storefront({ view = "home", initialGender = "all", initialQuery = "", initialProductId = "" }: { view?: "home" | "cart" | "catalog" | "shipping" | "contact" | "login" | "register" | "account" | "product"; initialProductId?:string; initialGender?: "all" | Collection; initialQuery?: string }) {
  const router = useRouter();
  const {user} = useSession();
  const [products,setProducts]=useState<DisplayProduct[]>([]);
  const [catalogLoading,setCatalogLoading]=useState(true);
  const [catalogError,setCatalogError]=useState("");
  const loadCatalog = useCallback(async (signal?: AbortSignal) => {
    setCatalogLoading(true);
    setCatalogError("");
    try {
      const { data } = await api.get<(ShopProduct & {
        category: string; collection: Collection; product_id: number;
        description: string | null; image_url: string | null;
      })[]>("/shop/catalog", { auth: false, signal, cache: "no-store" });
      if (signal?.aborted) return null;
      const current = data.map(p => {
        const colors = Array.from(new Set(p.variants.map(v => Object.keys(COLOR_LABELS).find(key => COLOR_LABELS[key] === v.color) ?? v.color)));
        return {
          databaseId: p.product_id, description: p.description, imageUrl: p.image_url,
          id: p.id, name: p.name, price: p.price, category: p.category.split(" · ")[0],
          collection: p.collection, image: "clothes", colors,
          sizes: Array.from(new Set(p.variants.map(v => Number(v.size)))).filter(Number.isFinite),
          variants: p.variants,
        };
      });
      setProducts(current);
      return current;
    } catch {
      if (!signal?.aborted) setCatalogError("No pudimos consultar el catálogo. Revisa tu conexión y vuelve a intentar.");
      return null;
    } finally {
      if (!signal?.aborted) setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadCatalog(controller.signal);
    return () => controller.abort();
  }, [loadCatalog]);
  const [search, setSearch] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [cart, setCart] = useState<Selection[]>([]);
  const [ready, setReady] = useState(false);
  const [guide, setGuide] = useState<Collection>("girls");
  const [panel, setPanel] = useState<"favorites" | null>(null);
  const [notice, setNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const continueFavorites = useRef<HTMLButtonElement>(null);
  const categoriesMenu = useRef<HTMLDetailsElement>(null);
  const accountMenu = useRef<HTMLDetailsElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    function closeOnOutsidePointer(event: PointerEvent) {
      if (!(event.target instanceof Node)) return;
      for (const details of [categoriesMenu.current, accountMenu.current]) {
        if (details && !details.contains(event.target)) details.open = false;
      }
      if (!header.current?.contains(event.target)) setMenuOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, []);

  useEffect(() => {
    if (menuOpen) categoriesMenu.current?.querySelector("summary")?.focus();
  }, [menuOpen]);

  function closeNavigation() {
    setMenuOpen(false);
    categoriesMenu.current?.removeAttribute("open");
    accountMenu.current?.removeAttribute("open");
  }

  function closeDropdownOnBlur(event: FocusEvent<HTMLDetailsElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
  }

  function followAccountLink(event: MouseEvent<HTMLAnchorElement>) {
    closeNavigation();
    if (view === "account" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      document.getElementById(event.currentTarget.hash.slice(1))?.focus();
    }
  }

  function handleNavigationEscape(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape") return;
    const details = [categoriesMenu.current, accountMenu.current].find(menu => menu?.open && menu.contains(event.target as Node));
    if (details) {
      event.preventDefault();
      details.querySelector("summary")?.focus();
      details.open = false;
    } else if (menuOpen) {
      event.preventDefault();
      closeNavigation();
      menuButton.current?.focus();
    }
  }

  useEffect(() => {
    const term = view === "catalog" ? initialQuery : new URLSearchParams(window.location.search).get("buscar") ?? "";
    setSearch(term);
    setQuery(term);
  }, [view, initialQuery]);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem("nm_home_selection") ?? "{}");
      if (saved && typeof saved === "object") {
        const data = saved as { cart?: unknown; favorites?: unknown };
        if (Array.isArray(data.favorites)) setFavorites(data.favorites.filter((id): id is string => typeof id === "string"));
        if (Array.isArray(data.cart)) setCart(data.cart.filter((item): item is Selection => {
          if (!item || typeof item !== "object") return false;
          const entry = item as Selection;
          return typeof entry.productId === "string" && Number.isFinite(entry.size) && typeof entry.color === "string" && Number.isInteger(entry.quantity) && entry.quantity > 0 && entry.quantity <= 99 && (entry.selected === undefined || typeof entry.selected === "boolean");
        }));
      }
    } catch { /* La portada funciona también sin almacenamiento local. */ }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) {
      try { localStorage.setItem("nm_home_selection", JSON.stringify({ cart, favorites })); } catch { /* almacenamiento deshabilitado */ }
    }
  }, [cart, favorites, ready]);
  useEffect(() => {
    if (panel) { dialog.current?.showModal(); } else { dialog.current?.close(); }
  }, [panel]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const toggleFavorite = (id: string) => setFavorites(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]);
  function removeDrawerFavorite(id: string, button: HTMLButtonElement) {
    const row = button.closest("li");
    const adjacent = row?.nextElementSibling ?? row?.previousElementSibling;
    const nextFocus = adjacent?.querySelector("button") ?? continueFavorites.current;
    if (button === document.activeElement) nextFocus?.focus({ preventScroll: true });
    toggleFavorite(id);
  }
  function addProduct(product: DisplayProduct, size: number, color: string) {
    setCart(previous => {
      const match = previous.find(item => item.productId === product.id && item.size === size && item.color === color);
      return match ? previous.map(item => item === match ? { ...item, quantity: Math.min(item.quantity + 1, 99), selected: true } : item) : [...previous, { productId: product.id, size, color, quantity: 1, selected: true }];
    });
    setNotice(`${product.name}, talla ${size}, agregado al carrito.`);
  }
  const cartCount = cart.reduce((count, item) => count + item.quantity, 0);
  const favoriteProducts = favorites.flatMap(id => {
    const product = products.find(item => item.id === id);
    return product ? [product] : [];
  });
  const favoriteCount = catalogLoading || catalogError ? favorites.length : favoriteProducts.length;
  const isHome = view === "home";
  const matches = products.filter(product => normalize(`${product.name} ${product.collection === "girls" ? "niñas natzumi" : "niños mathias"}`).includes(normalize(query)));
  const navItems = [["/#inicio", "Inicio"], ["/catalogo?genero=girls", "Niñas (Natzumi)"], ["/catalogo?genero=boys", "Niños (Mathias)"], ["/#tallas", "Guía de Tallas"], ["/envios", "Envíos"], ["/contacto", "Contacto"]];

  const detailProduct = products.find(product => product.id === initialProductId || String(product.databaseId) === initialProductId);
  const useCustomerTheme = !(view === "account" && user && isStaff(user));
  return <div data-customer-theme={useCustomerTheme ? "pastel" : undefined} className={`${styles.storefront} ${useCustomerTheme ? homeStyles.customerTheme : ""}`}>
    <a href="#contenido" className={styles.skipLink}>Saltar al contenido</a>
    {useCustomerTheme && <ul className={homeStyles.announcement}>
      <li>Envíos a todo el Perú</li>
      <li>Pagos 100% seguros</li>
      <li>Calidad garantizada</li>
      <li>Atención personalizada por WhatsApp</li>
    </ul>}
    <header
      ref={header}
      className={`${styles.header} ${useCustomerTheme ? homeStyles.header : ""}`}
      onKeyDown={handleNavigationEscape}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) closeNavigation();
      }}
    >
      <div className={`${styles.headerInner} ${useCustomerTheme ? homeStyles.headerInner : ""}`}>
        <Brand />
        <nav id="mobile-navigation" className={`${styles.nav} ${menuOpen ? styles.navOpen : ""} ${useCustomerTheme ? `${homeStyles.nav} ${menuOpen ? homeStyles.navExpanded : ""}` : ""}`} aria-label="Navegación principal">
          <details className={styles.categoriesMenu} ref={categoriesMenu} onBlur={closeDropdownOnBlur}>
            <summary>Categorías <span aria-hidden="true">⌄</span></summary>
            <div className={styles.categoryLinks}>{[["/catalogo", "✨ Ver catálogo completo"], ["/catalogo?genero=girls", "💗 Niñas (Natzumi)"], ["/catalogo?genero=boys", "💙 Niños (Mathias)"]].map(([href, label]) => <Link key={href} href={href} onClick={closeNavigation}>{label}</Link>)}</div>
          </details>
          {navItems.map(([href, text]) => {
            const active = (isHome && href === "/#inicio") || (view === "shipping" && href === "/envios") || (view === "contact" && href === "/contacto") || (view === "catalog" && initialGender !== "all" && href === `/catalogo?genero=${initialGender}`);
            return <Link key={href} href={href} className={active ? styles.activeNavLink : undefined} aria-current={active ? "page" : undefined} onClick={closeNavigation}>{text}</Link>;
          })}
        </nav>
        <div className={`${styles.headerActions} ${useCustomerTheme ? homeStyles.headerActions : ""}`}>
          {user && !isStaff(user) ? <details className={accountStyles.headerAccount} ref={accountMenu} onBlur={closeDropdownOnBlur}>
            <summary>Mi cuenta <span aria-hidden="true">⌄</span></summary>
            <div className={accountStyles.headerAccountLinks}>
              <Link href="/mi-cuenta#perfil" onClick={followAccountLink}>Perfil</Link>
              <Link href="/mi-cuenta#pedidos" onClick={followAccountLink}>Mis pedidos</Link>
              <Link href="/mi-cuenta#direccion" onClick={followAccountLink}>Dirección de entrega</Link>
            </div>
          </details> : <Link href={user ? "/admin" : "/login"}>{user ? "Mi cuenta" : "Iniciar sesión"}</Link>}
          <form className={`${styles.search} ${useCustomerTheme ? homeStyles.search : ""}`} role="search" onSubmit={event => { event.preventDefault(); const params = new URLSearchParams(); if (view === "catalog") { const gender = new URLSearchParams(window.location.search).get("genero"); if (gender === "girls" || gender === "boys") params.set("genero", gender); setQuery(search.trim()); } if (search.trim()) params.set("buscar", search.trim()); router.push(`/catalogo${params.size ? `?${params}` : ""}`); }}>
            <label className={styles.srOnly} htmlFor="home-search">Buscar productos</label>
            <input id="home-search" placeholder="Buscar productos..." value={search} onChange={event => { setSearch(event.target.value); if (!event.target.value) setQuery(""); }} />
            <button aria-label="Buscar"><Icon name="search" /></button>
          </form>
          <button type="button" className={styles.iconButton} aria-label={`Favoritos, ${favoriteCount} ${favoriteCount === 1 ? "producto" : "productos"}`} aria-haspopup="dialog" aria-controls="favorites-drawer" onClick={() => setPanel("favorites")}><Icon name="heart" />{ready && <span>{favoriteCount}</span>}</button>
          <Link href="/cart" className={`${styles.iconButton} ${view === "cart" ? styles.activeCartLink : ""}`} aria-label={`Abrir carrito, ${cartCount} prendas`} aria-current={view === "cart" ? "page" : undefined}><Icon name="cart" />{ready && <span>{cartCount}</span>}</Link>
          <button className={`${styles.menuButton} ${useCustomerTheme ? homeStyles.menuToggle : ""}`} ref={menuButton} aria-label={menuOpen ? "Cerrar menú principal" : "Abrir menú principal"} aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => menuOpen ? closeNavigation() : setMenuOpen(true)}><span aria-hidden="true">{menuOpen ? "✕" : "☰"}</span></button>
        </div>
      </div>
    </header>

    {view !== "cart" && view !== "account" && view !== "login" && view !== "register" && view !== "catalog" && catalogError && <p role="alert" className={isHome ? homeStyles.catalogError : undefined}>{catalogError}</p>}
    {view === "product" ? <ProductDetail product={detailProduct} loading={catalogLoading} error={catalogError} favorite={detailProduct ? favorites.includes(detailProduct.id) : false} onFavorite={() => { if (detailProduct) toggleFavorite(detailProduct.id); }} contact={CONTACT} colorLabels={COLOR_LABELS} onAdd={(size,color)=>{const product=products.find(p=>p.id===initialProductId||String(p.databaseId)===initialProductId);if(product)addProduct(product,size,Object.keys(COLOR_LABELS).find(key=>COLOR_LABELS[key]===color)??color);}}/> : view === "login" || view === "register" || view === "account" ? <Account mode={view} /> : view === "contact" ? <Contact contact={CONTACT} /> : view === "shipping" ? <Shipping contact={CONTACT} /> : view === "cart" ? <Cart products={products} catalogLoading={catalogLoading} catalogError={catalogError} loadCatalog={loadCatalog} cart={cart} setCart={setCart} ready={ready} colorLabels={COLOR_LABELS} contact={CONTACT} /> : view === "catalog" ? <Catalog products={products} loading={catalogLoading} error={catalogError} initialGender={initialGender} query={query} onClearQuery={() => { setQuery(""); setSearch(""); }} favorites={favorites} onFavorite={toggleFavorite} onAdd={addProduct} /> : <main id="contenido">
      <section className={homeStyles.hero} id="inicio" aria-labelledby="hero-title">
        <div className={`${styles.container} ${homeStyles.heroInner}`}>
          <div className={homeStyles.heroCopy}>
            <p className={homeStyles.heroEyebrow}>Ropa infantil · Tallas 4 a 12</p>
            <h1 id="hero-title">Ropa infantil con <span>estilo, calidad</span> y <span>comodidad ♡</span></h1>
            <p className={homeStyles.heroDescription}>Diseños modernos, cómodos y coloridos para niñas y niños, pensados en su día a día, sus juegos y todas sus grandes aventuras.</p>
            <div className={homeStyles.heroActions}>
              <Link href="/catalogo" className={`${styles.button} ${homeStyles.girlsAction}`}><Icon name="cart" />Ver catálogo completo</Link>
              <a href={CONTACT} target="_blank" rel="noopener noreferrer" className={`${styles.button} ${homeStyles.boysAction}`}><Icon name="whatsapp" />Comprar por WhatsApp</a>
            </div>
          </div>
          <HeroScene products={products} loading={catalogLoading} />
        </div>
      </section>

      <section className={homeStyles.benefits} id="envios" aria-label="Beneficios de comprar con nosotros">
        <ul className={`${styles.container} ${homeStyles.benefitGrid}`}>
          {[["Envíos a todo el Perú", "Recibe tu pedido donde estés"], ["Pagos seguros", "Compra con total confianza"], ["Excelente calidad", "Prendas duraderas y cómodas"], ["Atención personalizada", "Te ayudamos en todo momento"]].map(([title, detail], index) => <li className={homeStyles.benefit} key={title}>
            <span aria-hidden="true"><BenefitIcon index={index} /></span>
            <div><h2>{title}</h2><p>{detail}</p></div>
          </li>)}
        </ul>
      </section>

      <section className={homeStyles.featuredCategories} aria-labelledby="categories-title">
        <p className={homeStyles.categoryEyebrow}>Descubre nuestras</p>
        <h2 id="categories-title">Categorías <span>Destacadas</span></h2>
        <div className={homeStyles.categoryGrid}>
          {[
            { title: "Niñas (Natzumi)", detail: "Estilo y ternura en cada prenda", image: "vestido-mariposa.webp", href: "/catalogo?genero=girls" },
            { title: "Niños (Mathias)", detail: "Comodidad y estilo para sus aventuras", image: "polera-dinosaurio.webp", href: "/catalogo?genero=boys" },
            { title: "Básicos imprescindibles", detail: "Prendas versátiles para todo el año", image: "polo-good-vibes.webp", href: "/catalogo" },
          ].map(category => <Link href={category.href} className={homeStyles.categoryCard} key={category.title}>
            <div className={homeStyles.categoryImage}><Image src={`/products/floating/${category.image}`} alt="" fill sizes="(max-width: 860px) 40vw, 220px" /></div>
            <div><h3>{category.title}</h3><p>{category.detail}</p><span className={homeStyles.categoryCta}>Ver colección</span></div>
          </Link>)}
        </div>
      </section>

      {(["girls", "boys"] as const).map(collection => {
        const girls = collection === "girls";
        const items = matches.filter(product => product.collection === collection).slice(0, 4);
        return <section className={`${styles.collection} ${homeStyles.collection} ${girls ? `${styles.girls} ${homeStyles.natzumi}` : `${styles.boys} ${homeStyles.mathias}`}`} id={girls ? "natzumi" : "mathias"} key={collection} aria-labelledby={`${collection}-title`}>
          <div className={styles.container}>
            <div className={`${styles.sectionHeading} ${homeStyles.sectionHeading}`}><div><p className={styles.eyebrow}><span aria-hidden="true">{girls ? "🌸" : "🚀"}</span><span>{girls ? "Natzumi" : "Mathias"}</span></p><h2 id={`${collection}-title`}>Ropa para <span>{girls ? "Niñas" : "Niños"}</span></h2><p>{girls ? "Vestidos, conjuntos, polos y casacas" : "Poleras, conjuntos, polos y pantalones"} · Tallas 4–12</p></div><Link href={`/catalogo?genero=${collection}`} className={`${styles.button} ${girls ? styles.pinkButton : styles.blueButton}`}>Ver todo {girls ? "Natzumi" : "Mathias"} →</Link></div>
            {query && !catalogLoading && !catalogError && <p className={styles.searchResult}>{items.length} resultados para “{query}” <button onClick={() => { setSearch(""); setQuery(""); }}>Limpiar búsqueda</button></p>}
            <div className={`${styles.productGrid} ${homeStyles.productGrid}`}>{items.map(product => <ProductCard key={product.id} product={product} favorite={favorites.includes(product.id)} onFavorite={() => toggleFavorite(product.id)} onAdd={(size, color) => addProduct(product, size, color)} />)}</div>
            {catalogLoading && <p className={styles.empty}>Cargando colección…</p>}
            {!query && !catalogLoading && !catalogError && items.length === 0 && <p className={styles.empty}>0 prendas en esta colección.</p>}
          </div>
        </section>;
      })}

      <section className={`${styles.guide} ${homeStyles.guide}`} id="tallas" aria-labelledby="sizes-title">
        <div className={styles.guideHeading}><span className={homeStyles.guideEyebrow}>Compra con confianza</span><h2 id="sizes-title">Guía de tallas</h2><p>Encuentra la talla ideal para tu pequeño/a</p></div>
        <div className={styles.guideTabs} role="tablist" aria-label="Guía por colección"><button id="girls-tab" role="tab" aria-selected={guide === "girls"} aria-controls="size-panel" tabIndex={guide === "girls" ? 0 : -1} className={guide === "girls" ? styles.activeGirls : ""} onClick={() => setGuide("girls")} onKeyDown={event => { if (event.key === "ArrowRight" || event.key === "ArrowLeft") { setGuide("boys"); document.getElementById("boys-tab")?.focus(); } }}>💗 Niñas</button><button id="boys-tab" role="tab" aria-selected={guide === "boys"} aria-controls="size-panel" tabIndex={guide === "boys" ? 0 : -1} className={guide === "boys" ? styles.activeBoys : ""} onClick={() => setGuide("boys")} onKeyDown={event => { if (event.key === "ArrowRight" || event.key === "ArrowLeft") { setGuide("girls"); document.getElementById("girls-tab")?.focus(); } }}>💙 Niños</button></div>
        <div id="size-panel" role="tabpanel" tabIndex={0} aria-labelledby={guide === "girls" ? "girls-tab" : "boys-tab"} className={`${styles.tableWrap} ${guide === "boys" ? styles.boyTable : ""}`}><table><caption className={styles.srOnly}>Tabla de tallas para {guide === "girls" ? "niñas" : "niños"}</caption><thead><tr>{["Talla", "Edad", "Pecho", "Cintura", "Altura"].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead><tbody>{MEASUREMENTS.map(([size, ...values]) => <tr key={size}><th scope="row"><span>{size}</span></th>{values.map(value => <td key={value}>{value}</td>)}</tr>)}</tbody></table></div>
        <a href={CONTACT} target="_blank" rel="noopener noreferrer" className={`${styles.sizeHelp} ${homeStyles.sizeHelp}`}>¿Dudas con la talla? ¡Escríbenos por WhatsApp y te ayudamos! 💬</a>
      </section>

      <section className={`${styles.contactBanner} ${homeStyles.contactBanner}`} id="contacto"><div className={`${styles.contactInner} ${homeStyles.contactInner}`}><div><p className={`${styles.contactEyebrow} ${homeStyles.contactEyebrow}`}>¡La moda también es para ellos!</p><h2>Pequeñas prendas,<br /><span>grandes sonrisas 💖</span></h2><p>Tallas disponibles para niñas y niños. Si tienes dudas sobre la talla, escríbenos por WhatsApp.</p><div className={`${styles.contactSizes} ${homeStyles.contactSizes}`}>{(["girls", "boys"] as const).map(collection => <div key={collection} className={collection === "girls" ? styles.pinkSizes : styles.blueSizes}><strong>{collection === "girls" ? "💗 Niñas (Natzumi)" : "💙 Niños (Mathias)"}</strong><div>{SIZES.map(size => <a key={size} href="#tallas" onClick={() => setGuide(collection)} aria-label={`Ver guía ${collection === "girls" ? "niñas" : "niños"}, talla ${size}`}>{size}</a>)}</div></div>)}</div></div><div className={`${styles.contactCard} ${homeStyles.contactCard}`}><h3>¿Tienes alguna duda?</h3><p>Escríbenos y te ayudamos a elegir la talla perfecta</p><a href={CONTACT} target="_blank" rel="noopener noreferrer" className={`${styles.button} ${styles.whatsappButton}`}><Icon name="whatsapp" /> Consultar por WhatsApp →</a></div></div></section>
    </main>}

    {useCustomerTheme ? <StoreFooter contact={CONTACT} /> : <footer className={`${styles.footer} ${useCustomerTheme ? homeStyles.footer : ""}`}><div className={styles.footerInner}><div className={styles.footerGrid}><div><Brand footer /><p>Ropa infantil de calidad desde Gamarra, Lima.<br />Tallas 4 al 12 para niñas y niños.</p></div><div><h2>Colecciones</h2><Link href="/catalogo?genero=girls">💗 Natzumi (Niñas)</Link><Link href="/catalogo?genero=boys">💙 Mathias (Niños)</Link><Link href="/#tallas">📏 Guía de Tallas</Link></div><div><h2>Contacto</h2><p>📍 Gamarra, La Victoria, Lima</p><a href={CONTACT} target="_blank" rel="noopener noreferrer">📱 +51 987 654 321</a><p>🕐 Lun–Sáb 8AM–6PM</p><Link href="/envios">Envíos y recojo</Link><Link href="/envios#shipping-faq">Preguntas frecuentes sobre envíos</Link><Link href="/contacto">Escríbenos</Link></div></div><p className={styles.copyright}>© 2026 Natzumi &amp; Mathias – Ropa Infantil. Todos los derechos reservados.</p></div></footer>}
    <a href={CONTACT} target="_blank" rel="noopener noreferrer" className={styles.floatingWhatsapp}><Icon name="whatsapp" /> WhatsApp</a>
    <Nami contact={CONTACT} />
    <p className={`${styles.toast} ${notice ? styles.toastVisible : ""}`} role="status">{notice}</p>

    <dialog id="favorites-drawer" ref={dialog} aria-labelledby="selection-title" className={styles.drawer}
      onClose={() => setPanel(null)} onClick={event => { if (event.target === event.currentTarget) setPanel(null); }}>
      <div className={styles.drawerInner}>
        <header className={styles.drawerHeading}>
          <span className={styles.drawerHeart}><Icon name="heart" /></span>
          <div>
            <h2 id="selection-title">Tus favoritos</h2>
            <p aria-live="polite">{favoriteCount} {favoriteCount === 1 ? "prenda guardada" : "prendas guardadas"}</p>
          </div>
          <button type="button" className={styles.drawerClose} onClick={() => setPanel(null)} aria-label="Cerrar favoritos"><Icon name="close" /></button>
        </header>
        <div className={styles.drawerBody}>
          {!ready || (favorites.length > 0 && catalogLoading) ? <p className={styles.drawerMessage} role="status">Cargando favoritos…</p>
            : favorites.length > 0 && catalogError ? <p className={styles.drawerMessage} role="alert">{catalogError}</p>
            : favoriteProducts.length === 0 ? <div className={styles.drawerEmpty}>
              <span className={styles.drawerHeart}><Icon name="heart" /></span>
              <h3>Todavía no tienes favoritos</h3>
              <p>Toca el corazón de una prenda para guardarla aquí.</p>
            </div>
            : <ul className={styles.drawerList} aria-label="Prendas favoritas">{favoriteProducts.map(product => <li className={styles.drawerItem} key={product.id}>
              <Link className={styles.drawerProduct} href={`/catalogo/${encodeURIComponent(product.id)}`}>
                <span className={styles.drawerPhoto}><Image src={productImage(product)} unoptimized={!!product.imageUrl} alt="" width={76} height={82} /></span>
                <div><h3>{product.name}</h3><p>S/ {product.price}</p></div>
              </Link>
              <button type="button" className={styles.drawerRemove} title="Quitar de favoritos"
                aria-label={`Quitar ${product.name} de favoritos`} onClick={event => removeDrawerFavorite(product.id, event.currentTarget)}><Icon name="heart" /></button>
            </li>)}</ul>}
        </div>
        <footer className={styles.drawerFooter}>
          <button type="button" ref={continueFavorites} className={styles.continueButton} onClick={() => setPanel(null)}>Seguir explorando <Icon name="arrow" /></button>
        </footer>
      </div>
    </dialog>
  </div>;
}
