"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { productImage } from "@/lib/product-images";
import type { DisplayProduct } from "./Storefront";
import styles from "./HeroScene.module.css";

const INTERVAL_MS = 4000;
const SLOTS = [
  { className: styles.bear, offset: 0 },
  { className: [styles.tile, styles.dress].join(" "), offset: 2 },
  { className: [styles.tile, styles.rocket].join(" "), offset: 5 },
  { className: [styles.tile, styles.dino].join(" "), offset: 7 },
];

export default function HeroScene({
  products,
  loading,
}: {
  products: DisplayProduct[];
  loading: boolean;
}) {
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [linkFocused, setLinkFocused] = useState(false);
  const [imagesReady, setImagesReady] = useState(false);
  const [step, setStep] = useState(0);
  const featured = useMemo(() => {
    const main = products.find((product) => product.id === "polera-osito");
    return main
      ? [main, ...products.filter((product) => product.id !== main.id)]
      : products;
  }, [products]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let finished = 0;
    let cancelled = false;
    setImagesReady(false);
    setStep(0);
    const images = featured.map((product) => {
      const image = new window.Image();
      const complete = () => {
        finished += 1;
        if (!cancelled && finished === featured.length) setImagesReady(true);
      };
      image.onload = complete;
      image.onerror = complete;
      image.src = productImage(product);
      return image;
    });
    return () => {
      cancelled = true;
      images.forEach((image) => {
        image.onload = null;
        image.onerror = null;
      });
    };
  }, [featured]);

  useEffect(() => {
    if (
      paused ||
      reducedMotion ||
      linkFocused ||
      !imagesReady ||
      featured.length < 2
    )
      return;
    const timer = window.setInterval(() => {
      if (!document.hidden)
        setStep((current) => (current + 1) % featured.length);
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [paused, reducedMotion, linkFocused, imagesReady, featured.length]);

  return (
    <div
      className={[styles.scene, paused ? styles.paused : ""].join(" ")}
      data-hero-step={step}
      aria-busy={loading || (!imagesReady && featured.length > 0)}
      onFocusCapture={(event) =>
        setLinkFocused(Boolean((event.target as HTMLElement).closest("a")))
      }
      onBlurCapture={(event) =>
        setLinkFocused(
          event.relatedTarget instanceof Element &&
            event.currentTarget.contains(event.relatedTarget) &&
            Boolean(event.relatedTarget.closest("a")),
        )
      }
    >
      <div className={styles.glow} aria-hidden="true" />
      <div className={styles.composition}>
        <div className={styles.shadow} aria-hidden="true" />
        <div
          className={[styles.orbit, styles.orbitBack].join(" ")}
          aria-hidden="true"
        >
          <span />
        </div>
        {featured.length > 0 ? (
          SLOTS.map((slot, index) => {
            // Every offset traverses the entire catalog before the first product repeats.
            const product = featured[(step + slot.offset) % featured.length];
            return (
              <Link
                key={index}
                href={"/catalogo/" + encodeURIComponent(product.id)}
                className={slot.className}
                aria-label={"Ver " + product.name}
                data-hero-slot={index}
                data-product-id={product.id}
              >
                <span key={product.id} className={styles.productVisual}>
                  <Image
                    src={productImage(product)}
                    alt={product.name}
                    fill
                    unoptimized={Boolean(product.imageUrl)}
                    priority={index === 0}
                    sizes={
                      index === 0
                        ? "(max-width: 860px) 65vw, 470px"
                        : "(max-width: 860px) 25vw, 220px"
                    }
                  />
                </span>
              </Link>
            );
          })
        ) : (
          <p className={styles.sceneStatus} role="status">
            {loading
              ? "Preparando las prendas…"
              : "El catálogo todavía no tiene prendas disponibles."}
          </p>
        )}
        <div
          className={[styles.orbit, styles.orbitFront].join(" ")}
          aria-hidden="true"
        >
          <span />
        </div>
        <div className={styles.sparkles} aria-hidden="true">
          {Array.from({ length: 7 }, (_, index) => (
            <i key={index} />
          ))}
        </div>
        <span className={styles.heart} aria-hidden="true">
          ♡
        </span>
      </div>
      <button
        type="button"
        className={styles.motionButton}
        onClick={() => setPaused((value) => !value)}
        aria-pressed={paused}
        aria-label={
          paused
            ? "Reanudar animación de prendas"
            : "Pausar animación de prendas"
        }
      >
        <span aria-hidden="true">{paused ? "▷" : "Ⅱ"}</span>{" "}
        {paused ? "Reanudar" : "Pausar"}
      </button>
    </div>
  );
}
