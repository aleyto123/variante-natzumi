"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ApiClientError, api } from "@/lib/api";
import { errorMessage, money, type Customer, type Order } from "@/lib/operations";
import { useAdmin } from "./AdminSession";
import CameraBarcodeReader from "./CameraBarcodeReader";
import type { VariantOption } from "./Materials";
import { ScannerStatus, useScanner } from "./ScannerConnection";
import styles from "./Admin.module.css";
import cash from "./Sales.module.css";
import OwnerIcon from "./OwnerIcon";

type SaleVariant = VariantOption & { barcode: string; type?: string; product_id: number; category: string | null; image_url: string | null };
type CatalogMode = "products" | "categories" | "scanner";
type CashLine = { variant: SaleVariant; quantity: number };
type CashOrder = Omit<Order, "items"> & {
  confirmed_at?: string | null;
  notes?: string | null;
  items?: (NonNullable<Order["items"]>[number] & { id: number; variant_id: number })[];
};
const paymentMethods = ["Yape", "Efectivo", "Tarjeta"] as const;
type PaymentMethod = typeof paymentMethods[number];

const receiptDate = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "America/Lima",
});
const receiptTime = new Intl.DateTimeFormat("es-PE", { timeStyle: "short", timeZone: "America/Lima" });

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function GarmentPhoto({ variant, thumbnail = false }: { variant: SaleVariant; thumbnail?: boolean }) {
  return <div className={thumbnail ? cash.thumbnail : cash.photo}>
    {variant.image_url
      ? <Image src={variant.image_url} alt="" fill unoptimized sizes={thumbnail ? "60px" : "180px"} />
      : <OwnerIcon name="shirt" />}
  </div>;
}

export default function Sales() {
  const user = useAdmin();
  const canConfirm = user.permissions.includes("orders:write");
  const { subscribe } = useScanner();
  const [catalog, setCatalog] = useState<SaleVariant[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [mode, setMode] = useState<CatalogMode>("products");
  const [filter, setFilter] = useState("");
  const [choosing, setChoosing] = useState<number | null>(null);
  const [savingOnly, setSavingOnly] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [readerMode, setReaderMode] = useState<"usb" | "camera">("usb");
  const [customer, setCustomer] = useState("");
  const [search, setSearch] = useState("");
  const [scanCode, setScanCode] = useState("");
  const [lastRead, setLastRead] = useState<SaleVariant | null>(null);
  const [scanError, setScanError] = useState("");
  const [basket, setBasket] = useState<Record<number, CashLine>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertainDraft, setUncertainDraft] = useState(false);
  const [orderId, setOrderId] = useState<number | null>(null);
  const [order, setOrder] = useState<CashOrder | null>(null);
  const operation = useRef(false);
  const purchase = useRef(0);
  const scanInput = useRef<HTMLInputElement>(null);
  const scanRef = useRef<(code: string) => void>(() => {});

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get<SaleVariant[]>("/operations/variants"),
      api.get<Customer[]>("/customers?page_size=100"),
    ]).then(([variants, clients]) => {
      if (active) { setCatalog(variants.data); setCustomers(clients.data); }
    }).catch(cause => { if (active) setCatalogError(errorMessage(cause)); })
      .finally(() => { if (active) setCatalogLoading(false); });
    return () => { active = false; purchase.current += 1; };
  }, []);

  useEffect(() => {
    if (mode === "scanner" && orderId === null && !uncertainDraft) scanInput.current?.focus();
  }, [mode, orderId, uncertainDraft]);

  const searchTerm = normalize(search);
  const categories = [...new Set(catalog.map(variant => variant.category?.split(" · ")[0]).filter((value): value is string => !!value))].sort();
  const filters = [...new Set([
    ...["Niñas", "Niños"].filter(group => catalog.some(variant => variant.category?.split(" · ").includes(group))),
    ...categories,
  ])];
  const grouped = new Map<number, SaleVariant[]>();
  for (const variant of catalog) {
    if (filter && !variant.category?.split(" · ").includes(filter)) continue;
    const haystack = normalize([variant.name, variant.sku, variant.barcode, variant.category, variant.size, variant.color].join(" "));
    if (!haystack.includes(searchTerm)) continue;
    const group = grouped.get(variant.product_id);
    if (group) group.push(variant);
    else grouped.set(variant.product_id, [variant]);
  }
  const products = [...grouped.values()];

  function selectMode(next: CatalogMode) {
    setMode(next);
    setFilter("");
    setChoosing(null);
  }

  function startSale() {
    setPaymentMethod(null);
    purchase.current += 1;
    selectMode("products");
    setSavingOnly(false);
    setBasket({});
    setLastRead(null);
    setScanError("");
    setScanCode("");
    setSearch("");
    setCustomer("");
    setOrderId(null);
    setOrder(null);
    setUncertainDraft(false);
    setError("");
  }

  function changeQuantity(variant: SaleVariant, change: number) {
    setBasket(previous => {
      const next = { ...previous };
      const quantity = Math.max(0, Math.min(variant.stock, 99, (next[variant.id]?.quantity ?? 0) + change));
      if (quantity) next[variant.id] = { variant, quantity };
      else delete next[variant.id];
      return next;
    });
  }

  function accept(variant: SaleVariant) {
    setLastRead(variant);
    if (variant.price == null) {
      setScanError("Etiqueta leída. Esta talla y color todavía no tienen precio publicado.");
      return;
    }
    if (variant.stock < 1) {
      setScanError("Etiqueta leída. Esta talla y color no tienen unidades en almacén.");
      return;
    }
    if ((basket[variant.id]?.quantity ?? 0) >= Math.min(variant.stock, 99)) {
      setScanError("Ya agregaste todas las unidades disponibles para esta compra.");
      return;
    }
    setScanError("");
    changeQuantity(variant, 1);
  }

  scanRef.current = code => {
    code = code.trim();
    if (!code || operation.current || orderId !== null || uncertainDraft) return;
    const cached = catalog.find(v => v.barcode === code || v.sku === code);
    if (cached && cached.price != null && cached.stock > 0) {
      accept(cached);
      return;
    }
    const currentPurchase = purchase.current;
    api.get<SaleVariant>(`/operations/scan?code=${encodeURIComponent(code)}`).then(({ data }) => {
      if (currentPurchase !== purchase.current || operation.current) return;
      if (data.type !== "variant") {
        setLastRead(null);
        setScanError(`Código leído: ${code}. Corresponde a un lote de producción.`);
      } else {
        accept(data);
      }
    }).catch(cause => {
      if (currentPurchase !== purchase.current || operation.current) return;
      setLastRead(null);
      setScanError(`Código leído: ${code}. ${errorMessage(cause)}`);
    });
  };
  useEffect(() => {
    if (mode !== "scanner" || readerMode === "usb") return subscribe(code => scanRef.current(code));
  }, [mode, readerMode, subscribe]);

  async function run(action: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function loadOrder(id: number) {
    setOrder((await api.get<CashOrder>(`/orders/${id}`)).data);
  }

  function prepare(saveOnly = false) {
    if ((!saveOnly && !canConfirm) || !lines.length || orderId !== null || uncertainDraft) return;
    void run(async () => {
      purchase.current += 1;
      let id: number;
      try {
        const { data } = await api.post<Order>("/operations/sale-draft", {
          customer_id: customer ? Number(customer) : null,
          items: lines.map(({ variant, quantity }) => ({ variant_id: variant.id, quantity })),
        });
        id = data.id;
        if (!Number.isSafeInteger(id) || id <= 0) throw new Error("El pedido no devolvió un número válido.");
      } catch (cause) {
        if (cause instanceof ApiClientError && [400, 403, 404, 409, 422].includes(cause.status)) throw cause;
        setUncertainDraft(true);
        throw new Error("No se pudo comprobar si el pedido quedó registrado. Revísalo en Pedidos antes de abrir otra compra.");
      }
      setSavingOnly(saveOnly);
      setOrderId(id);
      await loadOrder(id);
    });
  }

  function confirm() {
    if (orderId === null || !canConfirm || order?.status !== "DRAFT" || !paymentMethod) return;
    void run(async () => {
      let updated: CashOrder;
      try {
        updated = (await api.post<CashOrder>(`/orders/${orderId}/confirm`, { payment_method: paymentMethod })).data;
      } catch (cause) {
        const latest = (await api.get<CashOrder>(`/orders/${orderId}`)).data;
        if (latest.status !== "CONFIRMED" && latest.status !== "COMPLETED") throw cause;
        updated = latest;
      }
      setOrder(updated);
      setBasket({});
      void api.get<SaleVariant[]>("/operations/variants").then(({ data }) => setCatalog(data)).catch(() => {});
    });
  }

  const lines = Object.values(basket);
  const units = lines.reduce((sum, line) => sum + line.quantity, 0);
  const total = lines.reduce((sum, { variant, quantity }) => sum + Math.round(Number(variant.price) * 100) * quantity, 0) / 100;
  const confirmed = order?.status === "CONFIRMED" || order?.status === "COMPLETED";
  const receiptTimestamp = order ? new Date(order.confirmed_at ?? order.created_at) : null;
  const canReviewPayment = order?.status === "DRAFT" && canConfirm;
  const recordedPayment = order?.notes?.split("\n").find(note => note.startsWith("Método de pago: "));
  const receiptSubtotal = (order?.items ?? []).reduce(
    (sum, line) => sum + Math.round(Number(line.unit_price) * 100) * line.quantity, 0
  ) / 100;

  return (
    <div className={cash.page}>
      <nav className={cash.breadcrumb} aria-label="Ruta de caja">
        <Link href="/admin">Panel de Gestión</Link><span aria-hidden="true">›</span><span>Ventas</span><span aria-hidden="true">›</span><strong aria-current="page">Caja</strong>
      </nav>
      <header className={cash.title}>
        <span><OwnerIcon name="cart" /></span>
        <div><h1>Caja</h1><p>Escanea, agrega las prendas, revisa el total y confirma el cobro.</p></div>
      </header>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {uncertainDraft ? (
        <section className={styles.card}>
          <h2>Verifica el pedido</h2>
          <p>Comprueba si se registró antes de iniciar otra compra.</p>
          <div className={styles.actions}>
            <Link href="/admin/pedidos">Revisar pedidos →</Link>
            <button type="button" className={styles.secondary} onClick={() => {
              if (window.confirm("¿Ya verificaste Pedidos y puedes iniciar otra compra?")) startSale();
            }}>Iniciar otra compra</button>
          </div>
        </section>
      ) : orderId !== null ? (
        <section className={cash.receipt} aria-labelledby="receipt-title">
          <header className={cash.receiptHeader}>
            <span className={cash.receiptIcon}><OwnerIcon name="orders" /></span>
            <div>
              <h2 id="receipt-title">{confirmed ? "Venta registrada" : savingOnly ? "Venta guardada como borrador" : "Revisar cobro"}</h2>
              <p>Comprobante interno de caja</p>
            </div>
            {(confirmed || canReviewPayment) && <span className={cash.receiptStatus}>
              <span aria-hidden="true">✓</span> {confirmed ? "Cobro confirmado" : savingOnly ? "Borrador guardado" : "Listo para confirmar"}
            </span>}
          </header>
          {order ? (
            <>
              <div className={cash.receiptMeta}>
                <strong><OwnerIcon name="orders" />{order.code}</strong>
                {receiptTimestamp && <time dateTime={receiptTimestamp.toISOString()}>{receiptDate.format(receiptTimestamp)} · {receiptTime.format(receiptTimestamp)}</time>}
                <span><OwnerIcon name="users" />Atendió {user.full_name}</span>
              </div>
              <div className={cash.receiptLayout}>
              <div className={cash.receiptTable}>
                <table className={styles.table} aria-label="Prendas de la venta">
                  <thead><tr><th>Prenda</th><th>Unidades</th><th>Precio unitario</th><th>Importe</th></tr></thead>
                  <tbody>
                    {order.items?.map(line => {
                      const variant = catalog.find(entry => entry.id === line.variant_id);
                      return <tr key={line.id}>
                        <td><div className={cash.receiptItem}>
                          {variant && <GarmentPhoto variant={variant} thumbnail />}
                          <span>{[line.name ?? "Prenda", line.size && `T${line.size}`, line.color].filter(Boolean).join(" · ")}</span>
                        </div></td>
                        <td>{line.quantity}</td>
                        <td>{money(line.unit_price)}</td>
                        <td>{money(Math.round(Number(line.unit_price) * 100) * line.quantity / 100)}</td>
                      </tr>;
                    })}
                  </tbody>
                </table>
              </div>
              <aside className={cash.receiptTotals} aria-label="Resumen del cobro">
                <div><span>Subtotal</span><strong>{money(receiptSubtotal)}</strong></div>
                <div><span>Descuento</span><strong className={cash.discount}>− {money(Math.max(0, receiptSubtotal - Number(order.total)))}</strong></div>
                <div className={cash.grandTotal}><strong>{confirmed ? "Total cobrado" : "Total a cobrar"}</strong><strong>{money(order.total)}</strong></div>
                {canReviewPayment && <fieldset className={cash.payment}>
                  <legend>Método de pago</legend>
                  <div>
                    {paymentMethods.map(method => <label key={method}>
                      <input type="radio" name="cash-payment" value={method} checked={paymentMethod === method} onChange={() => setPaymentMethod(method)} disabled={busy} />
                      <span>{method}</span>
                    </label>)}
                  </div>
                </fieldset>}
                {confirmed && recordedPayment && <p className={cash.recordedPayment}>{recordedPayment}</p>}
              </aside>
              </div>
              {order.status === "DRAFT" && (
                <p className={cash.receiptNotice}><span aria-hidden="true">ⓘ</span> Confirma después de recibir el pago. El stock se descontará al registrar la venta.</p>
              )}
              <div className={cash.receiptActions}>
                {canReviewPayment && (
                  <button type="button" className={cash.charge} disabled={busy || !paymentMethod} onClick={confirm}>
                    Confirmar cobro · {money(order.total)}
                  </button>
                )}
                {(confirmed || canReviewPayment) && <button type="button" className={cash.outline} disabled={!confirmed || busy} onClick={() => window.print()}><OwnerIcon name="orders" />Imprimir comprobante</button>}
                {(order.status !== "DRAFT" || savingOnly) && (
                  <button type="button" className={styles.primary} disabled={busy} onClick={startSale}>Iniciar otra compra</button>
                )}
                <Link href="/admin/pedidos">Revisar en Pedidos →</Link>
              </div>
            </>
          ) : <button type="button" className={styles.secondary} disabled={busy} onClick={() => void run(() => loadOrder(orderId))}>Recargar comprobante</button>}
        </section>
      ) : (
        <>
          <div className={cash.layout}>
            <section className={cash.panel} aria-label="Catálogo de caja">
              <div className={cash.tabs} role="group" aria-label="Modo de caja">
                <button type="button" aria-pressed={mode === "products"} onClick={() => selectMode("products")}><OwnerIcon name="shirt" />Productos</button>
                <button type="button" aria-pressed={mode === "categories"} onClick={() => selectMode("categories")}><OwnerIcon name="layers" />Por categoría</button>
                <button type="button" aria-pressed={mode === "scanner"} onClick={() => selectMode("scanner")}><OwnerIcon name="scan" />Escáner <span>(código de barras)</span></button>
              </div>
              {mode === "scanner" ? (
                <div className={cash.scanner}>
                  <div className={styles.tabs} role="group" aria-label="Tipo de lector">
                    <button type="button" aria-pressed={readerMode === "usb"} onClick={() => setReaderMode("usb")}>Lector USB</button>
                    <button type="button" aria-pressed={readerMode === "camera"} onClick={() => setReaderMode("camera")}>Usar celular o cámara</button>
                  </div>
                  {readerMode === "usb" ? <ScannerStatus /> : <CameraBarcodeReader onScan={code => scanRef.current(code)} />}
                  <form onSubmit={event => {
                    event.preventDefault();
                    scanRef.current(scanCode);
                    setScanCode("");
                  }}>
                    <label>Código de barras
                      <input ref={scanInput} value={scanCode} maxLength={100} disabled={busy} onChange={event => setScanCode(event.target.value)} placeholder="Escanea la etiqueta o escribe el código" />
                    </label>
                    <button type="submit" className={cash.outline} disabled={busy || !scanCode.trim()}>Agregar código</button>
                  </form>
                </div>
              ) : <>
                <div className={cash.searchRow}>
                  <label className={cash.search}>
                    <OwnerIcon name="search" />
                    <input aria-label="Buscar prendas" value={search} onChange={event => { setSearch(event.target.value); setChoosing(null); }} placeholder="Buscar por nombre, código o categoría…" />
                  </label>
                  <button type="button" className={cash.outline} aria-label="Abrir escáner" onClick={() => selectMode("scanner")}><OwnerIcon name="scan" /></button>
                </div>
                <div className={cash.filters} role="group" aria-label="Filtrar prendas">
                  {["", ...(mode === "categories" ? categories : filters)].map(value => (
                    <button key={value} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value); setChoosing(null); }}>
                      {value || "Todos"}
                    </button>
                  ))}
                </div>
                {catalogLoading && <p role="status">Cargando prendas…</p>}
                {catalogError && <p className={styles.error} role="alert">{catalogError}</p>}
                {!catalogLoading && !catalogError && products.length === 0 && <p>No se encontraron prendas.</p>}
                <div className={cash.grid}>
                  {products.map(variants => {
                    const product = variants.find(variant => variant.image_url) ?? variants[0];
                    const options = variants.filter(variant => variant.price != null && variant.stock > 0);
                    const prices = variants.flatMap(variant => variant.price == null ? [] : [Number(variant.price)]);
                    const stock = variants.reduce((sum, variant) => sum + variant.stock, 0);
                    return <article className={cash.tile} key={product.product_id}>
                      <GarmentPhoto variant={product} />
                      <div className={cash.tileBody}>
                        <strong>{product.name}</strong>
                        <small>Stock: {stock}</small>
                        <div className={cash.tileBottom}>
                          <b>{prices.length ? `${new Set(prices).size > 1 ? "Desde " : ""}${money(Math.min(...prices))}` : "Sin precio"}</b>
                          <button type="button" className={cash.plus} aria-label={`Agregar ${product.name}`} aria-expanded={options.length > 1 ? choosing === product.product_id : undefined} disabled={busy || options.length === 0} onClick={() => {
                            if (options.length === 1) accept(options[0]);
                            else setChoosing(choosing === product.product_id ? null : product.product_id);
                          }}>+</button>
                        </div>
                        {choosing === product.product_id && <div className={cash.variants} role="group" aria-label={`Tallas y colores de ${product.name}`}>
                          {options.map(variant => <button key={variant.id} type="button" disabled={busy || (basket[variant.id]?.quantity ?? 0) >= Math.min(variant.stock, 99)} onClick={() => { accept(variant); setChoosing(null); }}>
                            T{variant.size} · {variant.color} · {money(variant.price ?? 0)}
                          </button>)}
                        </div>}
                      </div>
                    </article>;
                  })}
                </div>
              </>}
              <div className={cash.feedback} aria-live="polite">
                {mode === "scanner" && lastRead && <p>Última lectura · <strong>{lastRead.name}</strong> · T{lastRead.size} · {lastRead.color}</p>}
                {scanError && <p className={styles.error} role="alert">{scanError}</p>}
              </div>
            </section>
            <section className={`${cash.panel} ${cash.cart}`} aria-labelledby="current-sale-title">
              <header className={cash.cartHeading}>
                <OwnerIcon name="cart" /><h2 id="current-sale-title">Venta actual</h2>
                <button type="button" className={cash.remove} disabled={busy || units === 0} onClick={() => { purchase.current += 1; setBasket({}); setScanError(""); setLastRead(null); }}>Vaciar</button>
              </header>
              {lines.length === 0 && <p className={cash.empty}>Agrega prendas desde el catálogo o el escáner.</p>}
              {lines.map(({ variant, quantity }) => (
                <div className={cash.line} key={variant.id}>
                  <GarmentPhoto variant={variant} thumbnail />
                  <div className={cash.item}><strong>{variant.name}</strong><small>Talla: {variant.size} · Color: {variant.color}</small></div>
                  <div className={cash.quantity}>
                    <button type="button" aria-label={`Quitar una unidad de ${variant.name}`} disabled={busy} onClick={() => changeQuantity(variant, -1)}>−</button>
                    <span>{quantity}</span>
                    <button type="button" aria-label={`Agregar una unidad de ${variant.name}`} disabled={busy || quantity >= Math.min(variant.stock, 99)} onClick={() => changeQuantity(variant, 1)}>+</button>
                  </div>
                  <strong className={cash.subtotal}>{money(Math.round(Number(variant.price) * 100) * quantity / 100)}</strong>
                  <button type="button" className={cash.remove} aria-label={`Quitar ${variant.name}, talla ${variant.size}`} disabled={busy} onClick={() => changeQuantity(variant, -quantity)}>×</button>
                </div>
              ))}
              <div className={cash.summary} aria-live="polite">
                <div><span>Subtotal ({units} {units === 1 ? "unidad" : "unidades"})</span><strong>{money(total)}</strong></div>
                <div className={cash.grandTotal}><strong>Total a cobrar</strong><strong>{money(total)}</strong></div>
              </div>
              <label className={cash.customer}>Cliente (opcional)
                <select value={customer} onChange={event => setCustomer(event.target.value)} disabled={busy}>
                  <option value="">Venta de mostrador</option>
                  {customers.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
                </select>
              </label>
              <button type="button" className={cash.charge} disabled={busy || !units || !canConfirm} onClick={() => prepare()}><OwnerIcon name="cart" />Cobrar venta <span aria-hidden="true">→</span></button>
              <div className={cash.secondaryActions}>
                <button type="button" className={cash.outline} disabled title="Disponible después de confirmar el cobro">Imprimir comprobante</button>
                <button type="button" className={cash.outline} disabled={busy || !units} onClick={() => prepare(true)}>Guardar venta</button>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
