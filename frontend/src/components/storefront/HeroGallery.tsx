"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { DEMO_FEATURED, productImage } from "@/lib/product-images";
import type { DisplayProduct } from "./Storefront";
import styles from "./Home.module.css";

const SLIDE_INTERVAL = 2770;

export default function HeroGallery({ products, loading, error }: {
  products: DisplayProduct[];
  loading: boolean;
  error: string;
}) {
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const featured = [
    ...DEMO_FEATURED.flatMap(id => products.filter(product => product.id === id)),
    ...products.filter(product => !DEMO_FEATURED.includes(product.id)),
  ].slice(0, 3);
  const count = featured.length;
  const active = count ? slide % count : 0;
  const product = featured[active];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (paused || hovered || focused || reducedMotion || count < 2) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setSlide(current => (current + 1) % count);
    }, SLIDE_INTERVAL);
    return () => window.clearInterval(timer);
  }, [paused, hovered, focused, reducedMotion, count]);

  function selectSlide(index: number) {
    setSlide(index);
    setPaused(true);
    setAnnouncement(`Prenda ${index + 1} de ${count}. ${featured[index].name}.`);
  }

  return <div
    className={styles.gallery}
    role="region"
    aria-roledescription="carrusel"
    aria-label="Prendas destacadas"
    onMouseEnter={() => setHovered(true)}
    onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    }}
  >
    <div className={styles.galleryFrame}>
      {product ? <Link
        key={product.id}
        className={styles.gallerySlide}
        href={`/catalogo/${encodeURIComponent(product.id)}`}
        aria-label={`Ver ${product.name}`}
      >
        <Image
          src={productImage(product)}
          alt=""
          fill
          unoptimized={Boolean(product.imageUrl)}
          sizes="(max-width: 700px) 92vw, (max-width: 860px) 550px, 46vw"
        />
        <div className={styles.galleryCaption}>
          <span>{product.collection === "girls" ? "Natzumi" : "Mathias"}</span>
          <strong>{product.name}</strong>
          <span>Ver prenda <span aria-hidden="true">↗</span></span>
        </div>
      </Link> : <div className={styles.galleryPlaceholder}>
        <Image src="/landing/clothes.jpg" alt="" fill sizes="(max-width: 700px) 92vw, 50vw" />
        <p role="status">{loading ? "Cargando prendas destacadas…" : error ? "No se pudieron cargar las prendas destacadas." : "0 prendas destacadas"}</p>
      </div>}
      {count > 1 && <>
        <button className={`${styles.galleryArrow} ${styles.previous}`} type="button" aria-label="Prenda anterior" onClick={() => selectSlide((active + count - 1) % count)}>‹</button>
        <button className={`${styles.galleryArrow} ${styles.next}`} type="button" aria-label="Prenda siguiente" onClick={() => selectSlide((active + 1) % count)}>›</button>
      </>}
    </div>
    {count > 1 && <div className={styles.galleryControls}>
      <div className={styles.galleryDots} role="group" aria-label="Elegir prenda destacada">
        {featured.map((item, index) => <button
          key={item.id}
          type="button"
          aria-label={`${index + 1} de ${count}. ${item.name}`}
          aria-current={active === index ? "true" : undefined}
          onClick={() => selectSlide(index)}
        />)}
      </div>
      {!reducedMotion && <button className={styles.galleryPause} type="button" onClick={() => setPaused(value => !value)}>
        {paused ? "Reanudar carrusel" : "Pausar carrusel"}
      </button>}
    </div>}
    <span className={styles.visuallyHidden} role="status">{announcement}</span>
  </div>;
}
