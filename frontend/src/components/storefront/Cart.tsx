"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { DisplayProduct, Selection } from "./Storefront";
import {useRouter} from "next/navigation";
import {api} from "@/lib/api";
import {useSession} from "@/lib/session";
import { errorMessage } from "@/lib/operations";
import { readCheckoutAttempt, submitCheckoutAttempt, type CheckoutReceipt } from "@/lib/checkout-attempt";
import {productImage} from "@/lib/product-images";
import styles from "./Cart.module.css";

type CartProps = {
  products: DisplayProduct[];
  catalogLoading: boolean;
  catalogError: string;
  loadCatalog: () => Promise<DisplayProduct[] | null>;
  cart: Selection[];
  setCart: Dispatch<SetStateAction<Selection[]>>;
  ready: boolean;
  colorLabels: Record<string, string>;
  contact: string;
};

const money = (cents: number) => `S/ ${(cents / 100).toFixed(2)}`;

function unitCents(price: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(price)) return null;
  const [soles, cents = "00"] = price.split(".");
  const total = Number(soles) * 100 + Number(cents.padEnd(2, "0"));
  return Number.isSafeInteger(total) ? total : null;
}

function cartLines(cart: Selection[], products: DisplayProduct[], colorLabels: CartProps["colorLabels"], verified: boolean) {
  return cart.map((item, index) => {
    const product = products.find(product => product.id === item.productId);
    const color = colorLabels[item.color] ?? item.color;
    const variant = verified ? product?.variants?.find(candidate =>
      Number(candidate.size) === item.size && candidate.color.toLowerCase() === color.toLowerCase()
    ) : undefined;
    return { item, index, product, color, variant, price: variant ? unitCents(variant.price) : null };
  });
}

function TrashIcon() {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" /></svg>;
}

function WhatsAppIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.5 11.7a8.5 8.5 0 0 1-12.7 7.4L3 20.5l1.4-4.7a8.5 8.5 0 1 1 16.1-4.1Z" /><path d="M8 7.5c0 4 4.5 8.5 8.5 8.5l1-2.5-3-1-1 1c-1.5-.7-2.8-2-3.5-3.5l1-1-1-2.5-2 .5Z" /></svg>;
}

function CartIcon({ name }: { name: "cart" | "bag" | "shirt" | "drop" | "tag" | "arrow" }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === "cart" && <><path d="m2 3 3 1 3 12h11l3-10H6" /><circle cx="9" cy="21" r="1" /><circle cx="18" cy="21" r="1" /></>}
    {name === "bag" && <><path d="M5 8h14l1 13H4L5 8Z" /><path d="M8 9V6a4 4 0 0 1 8 0v3m-7 5 3 3 4-5" /></>}
    {name === "shirt" && <path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4a4 4 0 0 1-8 0Z" />}
    {name === "drop" && <path d="M12 2S5 10 5 15a7 7 0 0 0 14 0c0-5-7-13-7-13Zm-3 14a3 3 0 0 0 3 3" />}
    {name === "tag" && <><path d="m3 12 9-9h9v9l-9 9-9-9Z" /><circle cx="16.5" cy="7.5" r="1" /></>}
    {name === "arrow" && <path d="m10 5-7 7 7 7M3 12h18" />}
  </svg>;
}

function HoodieDoodle() {
  return <svg className={styles.hoodieDoodle} viewBox="0 0 180 150" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m63 28 7-20 41 2 11 22-24 16-35-20Zm1 0-22 9-29 57 22 13 21-36-5 65 71 5 1-65 17 34 24-12-25-57-17-9M70 9l27 39 14-38M83 48l-1 18m23-16 1 18" /><path d="M78 95h31l6 22H72l6-22Z" /><circle cx="89" cy="78" r="12" /><circle cx="77" cy="67" r="5" /><circle cx="100" cy="67" r="5" /><path d="m86 80 4 3 4-3M22 21l6 7M8 42l10 2m21-35 3 10" /></svg>;
}

export default function Cart({
  products, catalogLoading, catalogError, loadCatalog, cart, setCart, ready, colorLabels, contact,
}: CartProps) {
  const { user, loading: sessionLoading } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState<{ key: string; receipt?: CheckoutReceipt } | null>(null);
  const submitting = useRef(false);
  const clearDialog = useRef<HTMLDialogElement>(null);
  const selectAllInput = useRef<HTMLInputElement>(null);

  const verified = !catalogLoading && !catalogError;
  const lines = cartLines(cart, products, colorLabels, verified);
  const selected = lines.filter(({ item }) => item.selected !== false);
  const hasInvalidLines = lines.some(({ price }) => price === null);
  const subtotal = selected.reduce((sum, { item, price }) => sum + (price ?? 0) * item.quantity, 0);
  const allSelected = lines.length > 0 && selected.length === lines.length;
  const selection = selected.map(({ item, color }) =>
    JSON.stringify([item.productId, item.size, color.toLowerCase(), item.quantity])
  ).sort();
  const attemptKey = ready && user && selection.length
    ? `nm_checkout_v1:${user.id}:${JSON.stringify(selection)}`
    : "";
  const currentAttempt = attempt?.key === attemptKey ? attempt : null;
  const saved = currentAttempt?.receipt;
  const canCheckout = !sessionLoading && verified && !hasInvalidLines && selected.length > 0 && !saved;

  useEffect(() => {
    if (!attemptKey) return;
    function restoreAttempt() {
      try {
        const stored = readCheckoutAttempt(attemptKey);
        setAttempt(stored ? { key: attemptKey, receipt: stored.receipt } : null);
      } catch {
        setAttempt(null);
      }
    }
    function syncAttempt(event: StorageEvent) {
      if (event.key === attemptKey || event.key === null) restoreAttempt();
    }
    restoreAttempt();
    window.addEventListener("storage", syncAttempt);
    return () => window.removeEventListener("storage", syncAttempt);
  }, [attemptKey]);

  useEffect(() => {
    if (selectAllInput.current) selectAllInput.current.indeterminate = selected.length > 0 && !allSelected;
  }, [selected.length, allSelected]);

  async function checkout() {
    if (!canCheckout || submitting.current) return;
    if (!user) {
      router.push("/login?next=/cart");
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const stored = readCheckoutAttempt(attemptKey);
      if (stored?.receipt) {
        setAttempt({ key: attemptKey, receipt: stored.receipt });
        return;
      }

      const currentProducts = await loadCatalog();
      if (!currentProducts) return;
      const currentLines = cartLines(cart, currentProducts, colorLabels, true);
      if (currentLines.some(({ price }) => price === null)) {
        setNotice("Cambió la disponibilidad. Corrige o elimina las prendas marcadas antes de continuar.");
        return;
      }
      const currentSelection = currentLines.filter(({ item }) => item.selected !== false);
      if (currentSelection.some(({ price }, index) => price !== selected[index].price)) {
        setNotice("Actualizamos los precios del carrito. Revisa el nuevo total y confirma otra vez.");
        return;
      }

      const items = currentSelection.map(({ item, variant }) => {
        if (!variant) throw new Error("No se pudo verificar una variante del carrito.");
        return { product_code: item.productId, size: variant.size, color: variant.color, quantity: item.quantity };
      });
      const receipt = await submitCheckoutAttempt(attemptKey, async requestId => {
        setAttempt({ key: attemptKey });
        const { data } = await api.post<CheckoutReceipt>("/shop/checkout", { request_id: requestId, items });
        return data;
      });
      setAttempt({ key: attemptKey, receipt });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function startAnotherOrder() {
    try {
      localStorage.removeItem(attemptKey);
      setAttempt(null);
      setNotice("Puedes revisar la selección y registrar un pedido nuevo.");
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  function updateLine(index: number, patch: Partial<Selection>) {
    setError("");
    setNotice("");
    setCart(previous => previous.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }

  function replaceVariant(line: (typeof lines)[number], variantId: number) {
    const variant = line.product?.variants?.find(option => option.id === variantId);
    if (!variant || !Number.isFinite(Number(variant.size))) return;
    const color = Object.keys(colorLabels).find(key => colorLabels[key] === variant.color) ?? variant.color;
    const size = Number(variant.size);
    const duplicate = lines.find(other => other.index !== line.index && other.item.productId === line.item.productId &&
      other.item.size === size && other.color.toLowerCase() === variant.color.toLowerCase());
    if (!duplicate) {
      updateLine(line.index, { size, color });
      return;
    }
    const quantity = line.item.quantity + duplicate.item.quantity;
    if (quantity > 99) {
      setError("Reduce la cantidad antes de combinar estas prendas. El máximo por variante es 99.");
      return;
    }
    setError("");
    setNotice("");
    setCart(previous => previous.map((item, index) => index === duplicate.index
      ? { ...item, quantity, selected: item.selected !== false || line.item.selected !== false }
      : item
    ).filter((_, index) => index !== line.index));
  }

  if (!ready) {
    return <main id="contenido" className={styles.cartMain} aria-busy="true"><p className={styles.cartLoading} role="status">Cargando tu carrito…</p></main>;
  }

  if (cart.length === 0) {
    return <main id="contenido" className={`${styles.cartMain} ${styles.emptyCart}`}>
      <div><span className={styles.emptyCartIcon} aria-hidden="true"><CartIcon name="cart" /></span><h1>Tu carrito está vacío</h1><p><strong>0 prendas en el carrito</strong>. Agrega productos para comenzar tu pedido.</p><Link href="/catalogo" className={`${styles.button} ${styles.pinkButton}`}>Ver catálogo</Link></div>
    </main>;
  }

  return <main id="contenido" className={styles.cartMain}>
    <div className={styles.cartTitleBar}><div className={styles.cartTitleInner}>
      <span className={styles.titleIcon}><CartIcon name="cart" /></span>
      <div className={styles.titleCopy}><div className={styles.titleRow}><h1>Mi carrito</h1><span className={styles.cartCount}>{lines.length} {lines.length === 1 ? "producto" : "productos"}</span></div><p>Revisa tus productos, ajusta cantidades y prepara tu pedido.</p></div>
      <button className={styles.clearCartButton} disabled={busy} onClick={() => clearDialog.current?.showModal()}>Vaciar carrito</button>
      <HoodieDoodle />
    </div></div>

    <div className={styles.cartColumns}>
      <section className={styles.cartItems} aria-label="Productos en tu carrito">
        {catalogLoading && <p className={styles.cartLoading} role="status">Verificando disponibilidad y precios…</p>}
        {catalogError && <div>
          <p role="alert">{catalogError} Tu selección sigue guardada.</p>
          <button type="button" className={`${styles.button} ${styles.whiteButton}`} disabled={busy} onClick={() => void loadCatalog()}>Reintentar consulta</button>
        </div>}
        <div className={styles.selectAllBar}>
          <label><input ref={selectAllInput} type="checkbox" disabled={busy} checked={allSelected} onChange={event => setCart(previous => previous.map(item => ({ ...item, selected: event.target.checked })))} />Seleccionar todo ({lines.length})</label>
          <span role="status">{selected.length} seleccionados</span>
        </div>

        {lines.map(line => {
          const { item, product, color, index, price, variant } = line;
          const name = product?.name ?? `Prenda (${item.productId})`;
          const alternatives = product?.variants?.filter(option => Number.isFinite(Number(option.size)) && unitCents(option.price) !== null) ?? [];
          return <article className={`${styles.cartItem} ${item.selected === false ? styles.unselectedItem : ""}`} key={JSON.stringify([item.productId, item.size, item.color])} style={price === null ? { paddingBottom: "2.25rem" } : undefined}>
          <label className={styles.lineCheckbox}><span className={styles.srOnly}>Seleccionar {name}, talla T{item.size}, color {color}</span><input type="checkbox" disabled={busy} checked={item.selected !== false} onChange={event => updateLine(index, { selected: event.target.checked })} /></label>
          <div className={styles.cartThumbnail}>{product && <Image src={productImage(product)} unoptimized={!!product.imageUrl} alt="" fill sizes="(max-width: 700px) 88px, 120px" />}</div>
          <div className={styles.cartItemDetails}>
            <h2>{name}</h2>
            <div className={styles.itemMeta}><p className={styles.cartVariant}><span><CartIcon name="shirt" />Talla: <strong>T{item.size}</strong></span><span><CartIcon name="drop" />Color: <strong>{color}</strong></span></p>
            {product && <span className={`${styles.collectionTag} ${product.collection === "boys" ? styles.blueCollectionTag : ""}`}><CartIcon name="tag" />Línea: {product.collection === "girls" ? "Natzumi" : "Mathias"}</span>}</div>
            {verified && price === null && <p>Variante no disponible. {alternatives.length ? "Elige otra combinación o elimina la prenda." : "Elimina la prenda para continuar."}</p>}
            {verified && price === null && alternatives.length > 0 && <select
              className="max-w-full" aria-label={`Cambiar talla y color de ${name}`}
              value=""
              disabled={busy}
              onChange={event => replaceVariant(line, Number(event.target.value))}
            >
              <option value="" disabled>Cambiar talla y color</option>
              {alternatives.map(option => <option key={option.id} value={option.id}>T{option.size} · {option.color} · S/ {option.price}</option>)}
            </select>}
            {verified && price !== null && variant && variant.stock < item.quantity && <p>Disponibilidad por confirmar.</p>}
            <div className={styles.quantityControl} role="group" aria-label={`Cantidad de ${name}, talla T${item.size}, color ${color}`}>
              <button onClick={() => updateLine(index, { quantity: Math.max(1, item.quantity - 1) })} disabled={busy || item.quantity <= 1} aria-label={`Reducir cantidad de ${name}`}>−</button>
              <output aria-live="polite">{item.quantity}</output>
              <button onClick={() => updateLine(index, { quantity: Math.min(99, item.quantity + 1) })} disabled={busy || item.quantity >= 99} aria-label={`Aumentar cantidad de ${name}`}>+</button>
            </div>
          </div>
          <button className={styles.removeCartItem} disabled={busy} onClick={() => setCart(previous => previous.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Eliminar ${name}, talla T${item.size}, color ${color}`}><TrashIcon /></button>
          <div className={`${styles.cartLinePrice} ${product?.collection === "boys" ? styles.blueLinePrice : ""}`}>
            {price === null ? <small>{verified ? "No disponible" : "Precio sin verificar"}</small>
              : <><strong>{money(price * item.quantity)}</strong><small>{money(price)} c/u</small></>}
          </div>
        </article>;
        })}
      </section>

      <aside className={styles.cartSummaryColumn} aria-labelledby="summary-title">
        <section className={styles.cartSummary}>
          <header><span className={styles.summaryIcon}><CartIcon name="bag" /></span><div><h2 id="summary-title">Resumen del pedido</h2><p>{selected.length} {selected.length === 1 ? "producto seleccionado" : "productos seleccionados"}</p></div></header>
          <div className={styles.summaryBody}>
            {!saved && <dl className={styles.summaryAmounts}>
              <div><dt>Subtotal</dt><dd>{verified ? money(subtotal) : "Por verificar"}</dd></div>
              <div><dt>Envío</dt><dd className={styles.shippingNote}>A coordinar <span aria-hidden="true">ⓘ</span></dd></div>
              <div className={styles.cartTotal}><dt>Total</dt><dd><output aria-live="polite">{verified ? money(subtotal) : "Por verificar"}</output></dd></div>
            </dl>}
            {verified && hasInvalidLines && !saved && <p>Corrige o elimina las prendas no disponibles para registrar el pedido.</p>}
            {saved ? <>
              <p role="status">Pedido {saved.code} registrado. Total: S/ {saved.total}. Pendiente de confirmar disponibilidad y pago.</p>
              <a className={`${styles.button} ${styles.whatsappButton}`} href={`${contact}?text=${encodeURIComponent(`Hola, registré el pedido ${saved.code} por S/ ${saved.total}. Quisiera coordinar disponibilidad, pago y envío.`)}`} target="_blank" rel="noopener noreferrer"><WhatsAppIcon/> Coordinar por WhatsApp</a>
              <Link href="/mi-cuenta">Ver mis pedidos</Link>
              <button type="button" className={styles.keepShopping} onClick={startAnotherOrder}>Preparar otro pedido con esta selección</button>
            </> : <button disabled={busy || !canCheckout} onClick={checkout} className={`${styles.button} ${styles.whatsappButton} ${styles.checkoutButton}`}>
              <CartIcon name="cart" />{busy ? "Verificando pedido…" : sessionLoading ? "Verificando sesión…" : !user ? "Iniciar sesión para comprar" : currentAttempt ? "Reintentar registro" : "Registrar pedido"}
            </button>}
            {currentAttempt && !saved && !busy && <p>
              Si el pedido ya se registró, el reintento recuperará el mismo código. <Link href="/mi-cuenta">Consultar mis pedidos</Link>
            </p>}
            {notice && <p role="status">{notice}</p>}
            {error && <p role="alert">{error} <Link href="/mi-cuenta">Revisar mis datos y pedidos</Link></p>}
            <Link href="/catalogo" className={styles.keepShopping}><CartIcon name="arrow" />Seguir comprando</Link>
          </div>
          <footer className={styles.paymentMethods}><h3>Medios de pago aceptados</h3><div><span>💳 Tarjeta</span><span>📱 Yape</span><span>📲 Plin</span></div></footer>
        </section>
        <div className={styles.whatsappNote}><WhatsAppIcon /><div><h3>¿Prefieres por WhatsApp?</h3><p>Registra tu pedido con tu cuenta. Luego podrás compartir su código por WhatsApp para confirmar disponibilidad, pago y envío.</p></div></div>
      </aside>
    </div>

    <dialog ref={clearDialog} className={styles.clearCartDialog} aria-labelledby="clear-cart-title">
      <h2 id="clear-cart-title">¿Vaciar tu carrito?</h2><p>Se quitarán todas las prendas de tu selección.</p><div><button autoFocus onClick={() => clearDialog.current?.close()}>Conservar prendas</button><button disabled={busy} onClick={() => { clearDialog.current?.close(); setCart([]); }}>Sí, vaciar carrito</button></div>
    </dialog>
  </main>;
}
