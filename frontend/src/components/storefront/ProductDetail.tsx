"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { productImage } from "@/lib/product-images";
import type { DisplayProduct } from "./Storefront";
import styles from "./ProductDetail.module.css";

type IconName = "heart" | "cart" | "book" | "truck" | "shield" | "box" | "expand" | "whatsapp" | "home";
function DetailIcon({ name }: { name: IconName }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "heart" && <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />}
    {name === "cart" && <><path d="m2 3 3 1 3 12h11l3-10H6" /><circle cx="9" cy="21" r="1" /><circle cx="18" cy="21" r="1" /></>}
    {name === "book" && <><path d="M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Zm0 0v15M6 6v9m12-9v9" /></>}
    {name === "truck" && <><path d="M2 4h12v13H2zM14 9h4l4 5v3h-8" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></>}
    {name === "shield" && <path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6l9-4Zm-4 9 3 3 5-6" />}
    {name === "box" && <path d="m12 2 10 5v11l-10 4L2 18V7l10-5Zm0 10L2 7m10 5L22 7m-10 5v10M7 4.5l10 5v4" />}
    {name === "expand" && <path d="M9 3H3v6m0-6 7 7m5-7h6v6m0-6-7 7M3 15v6h6m-6 0 7-7m11 1v6h-6m6 0-7-7" />}
    {name === "whatsapp" && <><path d="M20.5 11.7a8.5 8.5 0 0 1-12.7 7.4L3 20.5l1.4-4.7a8.5 8.5 0 1 1 16.1-4.1Z" /><path d="M8 7.5c0 4 4.5 8.5 8.5 8.5l1-2.5-3-1-1 1c-1.5-.7-2.8-2-3.5-3.5l1-1-1-2.5-2 .5Z" /></>}
    {name === "home" && <path d="m2 11 10-9 10 9M5 9v13h5v-7h4v7h5V9" />}
  </svg>;
}

// Acercamientos de la imagen real de la prenda, sin inventar otras fotografías.
const VIEWS = [
  { label: "Vista completa", zoom: 1, origin: "50% 50%" },
  { label: "Detalle del diseño", zoom: 2.4, origin: "50% 48%" },
  { label: "Detalle superior", zoom: 2.2, origin: "50% 15%" },
  { label: "Detalle inferior", zoom: 2.4, origin: "40% 85%" },
  { label: "Detalle de la tela", zoom: 3.2, origin: "70% 45%" },
];

function ProductOrbit({ front = false }: { front?: boolean }) {
  // Ambas capas comparten geometría y tiempos para rodear la prenda sin deformar el aro.
  return <svg className={`${styles.orbit} ${front ? styles.orbitFront : ""}`} viewBox="0 0 640 640" fill="none" aria-hidden="true">
    <g transform="rotate(-28 320 320)">
      <ellipse className={styles.orbitTrack} cx="320" cy="320" rx="298" ry="108" />
      <ellipse className={styles.orbitGlow} cx="320" cy="320" rx="298" ry="108" pathLength="100" />
      <ellipse className={styles.orbitTrail} cx="320" cy="320" rx="298" ry="108" pathLength="100" />
      <ellipse className={styles.orbitLight} cx="320" cy="320" rx="298" ry="108" pathLength="100" />
    </g>
  </svg>;
}

type Props = { product?: DisplayProduct; loading: boolean; error: string; favorite: boolean; onFavorite: () => void; contact: string; colorLabels: Record<string, string>; onAdd: (size: number, color: string) => void };
export default function ProductDetail({ product, loading, error, favorite, onFavorite, contact, colorLabels, onAdd }: Props) {
  const [variantId, setVariantId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [view, setView] = useState(0);
  const lightbox = useRef<HTMLDialogElement>(null);
  useEffect(() => { setVariantId(product?.variants?.[0]?.id ?? null); setAdded(false); setQuantity(1); setView(0); lightbox.current?.close(); }, [product]);
  const variants = product?.variants ?? [];
  const selected = variants.find(variant => variant.id === variantId) ?? variants[0];
  if (loading) return <main id="contenido" className={styles.page} aria-busy="true"><p className={styles.message}>Cargando producto…</p></main>;
  if (!product) return <main id="contenido" className={styles.page}><div className={styles.message}><h1>{error ? "No pudimos cargar la prenda" : "Producto no disponible"}</h1><p>{error || "Esta prenda ya no está publicada en el catálogo."}</p><Link href="/catalogo">Volver al catálogo</Link></div></main>;
  const sizes = Array.from(new Set(variants.map(variant => variant.size)));
  const colors = Array.from(new Set(variants.map(variant => variant.color)));
  const imageStyle = { "--image-zoom": VIEWS[view].zoom, "--image-origin": VIEWS[view].origin } as CSSProperties;
  const whatsappMessage = `Hola, me interesa ${product.name}, talla ${selected?.size ?? "por confirmar"}, color ${selected?.color ?? "por confirmar"}. Cantidad: ${quantity}.`;
  function setAmount(value: number) { setQuantity(Math.max(1, Math.min(99, Math.trunc(value || 1)))); setAdded(false); }

  return <main id="contenido" className={styles.page}>
    <div className={styles.container}>
      <nav className={styles.breadcrumb} aria-label="Ruta de navegación"><Link href="/" aria-label="Inicio"><DetailIcon name="home" /><span>Inicio</span></Link><span aria-hidden="true">›</span><Link href="/catalogo">Catálogo</Link><span aria-hidden="true">›</span><span aria-current="page">{product.name}</span></nav>
      <div className={styles.layout}>
        <section className={styles.gallery} aria-label={`Imágenes de ${product.name}`}>
          <div className={`${styles.image} ${view > 0 ? styles.detailView : ""}`} style={imageStyle}>
            <span className={styles.cloud} aria-hidden="true" /><span className={styles.cloudBottom} aria-hidden="true" />
            <ProductOrbit /><span className={styles.sparkles} aria-hidden="true">✦</span>
            <div className={styles.floating}><Image className={styles.cropImage} src={productImage(product)} alt={`${product.name}: ${VIEWS[view].label.toLowerCase()}`} fill priority unoptimized={!!product.imageUrl} sizes="(max-width: 760px) 90vw, 600px" /></div>
            <ProductOrbit front />
            {product.badge && <span className={styles.badge}>{product.badge}</span>}
            <button className={`${styles.favorite} ${favorite ? styles.favorited : ""}`} onClick={onFavorite} aria-label={`${favorite ? "Quitar de" : "Añadir a"} favoritos: ${product.name}`} aria-pressed={favorite}><DetailIcon name="heart" /></button>
            <button className={styles.expand} onClick={() => lightbox.current?.showModal()} aria-label={`Ampliar imagen de ${product.name}`}><DetailIcon name="expand" /></button>
          </div>
          <div className={styles.galleryControls}><button className={styles.galleryArrow} aria-label="Imagen anterior" onClick={() => setView((view + VIEWS.length - 1) % VIEWS.length)}>‹</button><div className={styles.thumbnails}>{VIEWS.map((item, index) => <button key={item.label} aria-label={item.label} aria-pressed={view === index} onClick={() => setView(index)} style={{ "--image-zoom": item.zoom, "--image-origin": item.origin } as CSSProperties}><Image className={styles.cropImage} src={productImage(product)} unoptimized={!!product.imageUrl} alt="" fill sizes="100px" /></button>)}</div><button className={styles.galleryArrow} aria-label="Imagen siguiente" onClick={() => setView((view + 1) % VIEWS.length)}>›</button></div>
          <p className={styles.galleryCaption}>{VIEWS[view].label}</p>
        </section>

        <section className={styles.info} aria-labelledby="product-name">
          <p className={styles.collection}><span aria-hidden="true">♥</span>{product.collection === "girls" ? "Natzumi · Niñas" : "Mathias · Niños"} · {product.category}</p>
          <h1 id="product-name">{product.name}</h1><p className={styles.price}>S/ {selected?.price ?? product.price}</p>
          <p className={styles.description}>{product.description || `${product.name} de nuestra colección infantil. Elige la talla y el color para preparar tu pedido.`}</p>
          <div className={styles.sizeRow}><fieldset><legend>Talla: <strong>{selected?.size ?? "—"}</strong></legend><div className={styles.sizes}>{sizes.map(size => <button key={size} type="button" aria-pressed={selected?.size === size} onClick={() => { setVariantId((variants.find(variant => variant.size === size && variant.color === selected?.color) ?? variants.find(variant => variant.size === size))!.id); setAdded(false); }}>{size}</button>)}</div></fieldset><Link className={styles.sizeGuide} href="/#tallas"><DetailIcon name="book" />Guía de tallas</Link></div>
          <fieldset className={styles.colorField}><legend>Color: <strong>{selected?.color ?? "—"}</strong></legend><div className={styles.colors}>{colors.map(color => { const swatch = Object.entries(colorLabels).find(([, label]) => label === color)?.[0]; return <button key={color} type="button" className={swatch ? styles.swatch : styles.colorText} style={swatch ? { backgroundColor: swatch } : undefined} disabled={!variants.some(variant => variant.size === selected?.size && variant.color === color)} aria-label={color} title={color} aria-pressed={selected?.color === color} onClick={() => { setVariantId(variants.find(variant => variant.size === selected?.size && variant.color === color)!.id); setAdded(false); }}>{swatch ? <span aria-hidden="true">{selected?.color === color ? "✓" : ""}</span> : color}</button>; })}</div></fieldset>
          {selected && <p className={`${styles.stock} ${selected.stock > 0 ? styles.available : ""}`}><span aria-hidden="true" />{selected.stock > 0 ? `${selected.stock} unidades disponibles` : "Disponibilidad por confirmar"}</p>}
          <div className={styles.quantityRow}><label htmlFor="product-quantity">Cantidad:</label><div className={styles.quantity}><button aria-label="Reducir cantidad" disabled={quantity <= 1} onClick={() => setAmount(quantity - 1)}>−</button><input id="product-quantity" type="number" min={1} max={99} step={1} value={quantity} onChange={event => setAmount(Number(event.target.value))} /><button aria-label="Aumentar cantidad" disabled={quantity >= 99} onClick={() => setAmount(quantity + 1)}>+</button></div></div>
          <button className={styles.add} disabled={!selected} onClick={() => { if (selected) { for (let i = 0; i < quantity; i++) onAdd(Number(selected.size), selected.color); setAdded(true); } }}><DetailIcon name="cart" />Agregar al carrito</button>
          {added && <p role="status" className={styles.success}>Agregaste {quantity} {quantity === 1 ? "prenda" : "prendas"} al carrito. <Link href="/cart">Ver carrito</Link></p>}
          <a className={styles.whatsapp} href={`${contact}?text=${encodeURIComponent(whatsappMessage)}`} target="_blank" rel="noopener noreferrer"><DetailIcon name="whatsapp" />Comprar por WhatsApp</a>
          <p className={styles.note}>El envío y el pago se coordinan al confirmar tu pedido.</p>
          <ul className={styles.benefits}>{([["truck", "Envío a todo el Perú"], ["shield", "Pago seguro"], ["box", "Calidad garantizada"]] as const).map(([icon, label]) => <li key={icon}><span><DetailIcon name={icon} /></span>{label}</li>)}</ul>
        </section>
      </div>
    </div>
    <dialog ref={lightbox} className={styles.lightbox} aria-labelledby="image-dialog-title" onClick={event => { if (event.target === event.currentTarget) lightbox.current?.close(); }}><div className={styles.lightboxInner}><h2 id="image-dialog-title" className={styles.srOnly}>Imagen ampliada de {product.name}</h2><button className={styles.closeImage} onClick={() => lightbox.current?.close()} aria-label="Cerrar imagen ampliada">✕</button><div className={styles.expandedImage} style={imageStyle}><Image className={styles.cropImage} src={productImage(product)} unoptimized={!!product.imageUrl} alt={`${product.name}: ${VIEWS[view].label.toLowerCase()}`} fill sizes="min(90vw, 800px)" /></div></div></dialog>
  </main>;
}
