"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, authApi, clearTokens, getRefreshToken, setTokens } from "@/lib/api";
import { AvatarPicker } from "../profile/AvatarPicker";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { errorMessage, money, type Order } from "@/lib/operations";
import { isStaff, roleLabel, useSession } from "@/lib/session";
import type { CurrentUser } from "@/types";
import styles from "./Account.module.css";
import LoginPresentation from "./LoginPresentation";

const sections = [
  ["perfil", "Perfil"],
  ["direccion", "Dirección de entrega"],
  ["pedidos", "Mis pedidos"],
] as const;

type Profile = { full_name: string; phone: string | null; address: string | null };
type LoadState<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: T };

function useAccountResource<T>(path: string) {
  const [state, setState] = useState<LoadState<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.get<T>(path, { signal: controller.signal, cache: "no-store" }).then(
      ({ data }) => {
        if (!controller.signal.aborted) setState({ status: "ready", data });
      },
      error => {
        if (!controller.signal.aborted) setState({ status: "error", message: errorMessage(error) });
      },
    );
    return () => controller.abort();
  }, [path, attempt]);

  return {
    state,
    retry() {
      setState({ status: "loading" });
      setAttempt(value => value + 1);
    },
    update(data: T) { setState({ status: "ready", data }); },
  };
}

function accountSection() {
  const id = window.location.hash.slice(1);
  return sections.find(([section]) => section === id)?.[0];
}

function loginUrl() {
  const section = accountSection();
  return `/login?next=${encodeURIComponent(section ? `/mi-cuenta#${section}` : "/mi-cuenta")}`;
}

function AccountPage() {
  const router = useRouter();
  const { user, loading } = useSession();

  useEffect(() => {
    if (!loading && !user) router.replace(loginUrl());
  }, [loading, router, user]);

  if (!user || loading) return <main id="contenido" className={styles.page} aria-busy={loading}>
    <section className={`${styles.card} ${styles.authCard}`}>
      <h1>Mi cuenta</h1>
      <p role="status">{loading ? "Verificando tu sesión…" : "Inicia sesión para ver tu perfil y tus pedidos."}</p>
      {!loading && <Link href="/login">Iniciar sesión</Link>}
    </section>
  </main>;

  return <CustomerAccount key={user.id} user={user} />;
}

function CustomerAccount({ user }: { user: CurrentUser }) {
  const router = useRouter();
  const profile = useAccountResource<Profile>("/account/profile");
  const orders = useAccountResource<Order[]>("/account/orders");
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const id = accountSection();
    if (id) document.getElementById(id)?.focus();
  }, []);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    const data = {
      full_name: String(form.get("full_name")).trim(),
      phone: String(form.get("phone")).trim(),
      address: String(form.get("address")).trim(),
    };
    try {
      await api.patch("/account/profile", data);
      profile.update(data);
      setNotice("Tus datos y tu dirección se guardaron.");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    setLeaving(true);
    const refresh = getRefreshToken();
    try {
      if (refresh) await authApi.logout(refresh);
    } catch {
      // La sesión local se cierra aunque no se pueda contactar con el servidor.
    } finally {
      clearTokens();
      router.push("/");
    }
  }

  return <main id="contenido" className={styles.page}><div className={styles.account}>
    <header className={styles.accountHeading}>
      <div><p className={styles.eyebrow}>Tu espacio</p><h1>Mi cuenta</h1>
        <p>Hola, {profile.state.status === "ready" ? profile.state.data.full_name : user.full_name}.</p>
      </div>
      <button type="button" disabled={leaving} onClick={logout}>{leaving ? "Cerrando sesión…" : "Cerrar sesión"}</button>
    </header>
    <nav aria-label="Secciones de Mi cuenta" className={styles.accountNav}>
      {sections.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
    </nav>
    {isStaff(user) && <Link className={styles.adminLink} href="/admin">Abrir panel · {roleLabel(user)} →</Link>}
    <div className={styles.accountGrid}>
      <section className={styles.card} aria-labelledby="perfil">
        <h2 id="perfil" tabIndex={-1}>Perfil</h2>
        {user.avatar_id && <ProfileAvatar id={user.avatar_id} size={96} />}
        <AvatarPicker avatarId={user.avatar_id} />
        {profile.state.status === "loading" && <p role="status">Cargando tu perfil…</p>}
        {profile.state.status === "error" && <>
          <p role="alert" className={styles.error}>No pudimos cargar tu perfil. {profile.state.message}</p>
          <button type="button" className={styles.secondary} onClick={profile.retry}>Reintentar perfil</button>
        </>}
        <form onSubmit={saveProfile}>
          <fieldset disabled={saving || profile.state.status !== "ready"} className={styles.profileFields}>
            {profile.state.status === "ready" && <><label>Nombre<input name="full_name" required minLength={2} maxLength={150} defaultValue={profile.state.data.full_name} autoComplete="name" /></label>
            <label>Celular<input name="phone" required type="tel" minLength={7} maxLength={40} defaultValue={profile.state.data.phone ?? ""} autoComplete="tel" /></label></>}
            <div className={styles.addressFields}>
              <h3 id="direccion" tabIndex={-1}>Dirección de entrega</h3>
              <p>Esta es la dirección guardada para tus próximos pedidos.</p>
              {profile.state.status === "ready" && <label>Dirección<textarea name="address" required maxLength={300} defaultValue={profile.state.data.address ?? ""} autoComplete="street-address" /></label>}
            </div>
          </fieldset>
          {profile.state.status === "ready" && <button className={styles.primary} disabled={saving}>{saving ? "Guardando…" : "Guardar datos"}</button>}
          {error && <p role="alert" className={styles.error}>{error}</p>}
          {notice && <p role="status" className={styles.notice}>{notice}</p>}
        </form>
      </section>

      <section className={styles.card} aria-labelledby="pedidos">
        <h2 id="pedidos" tabIndex={-1}>Mis pedidos</h2>
        {orders.state.status === "loading" && <p role="status">Cargando tus pedidos…</p>}
        {orders.state.status === "error" && <>
          <p role="alert" className={styles.error}>No pudimos cargar tus pedidos. {orders.state.message}</p>
          <button type="button" className={styles.secondary} onClick={orders.retry}>Reintentar pedidos</button>
        </>}
        {orders.state.status === "ready" && (orders.state.data.length
          ? orders.state.data.map(order => <OrderCard key={order.id} order={order} />)
          : <p>0 pedidos registrados. <Link href="/catalogo">Explorar catálogo →</Link></p>)}
      </section>
    </div>
  </div></main>;
}

function OrderCard({ order }: { order: Order }) {
  const status = order.status === "DRAFT" ? "Pendiente de confirmar disponibilidad y pago"
    : order.status === "CANCELLED" ? "Cancelado"
    : order.status === "COMPLETED" ? "Pedido cerrado" : "Compra confirmada";

  return <article className={styles.order}>
    <div><strong>{order.code}</strong><span>{money(order.total)}</span></div>
    <p>{new Date(order.created_at).toLocaleDateString("es-PE")} · {status}</p>
    {order.items?.length === 0 && <p>0 prendas en este pedido.</p>}
    {order.items?.map((line, index) => <p key={index}>{line.quantity} × {line.name} · T{line.size} · {line.color}</p>)}
    {order.delivery_address && <p>Entrega coordinada en {order.delivery_address}</p>}
  </article>;
}

export default function Account({ mode }: { mode: "login" | "register" | "account" }) {
  return mode === "account" ? <AccountPage /> : <Authentication mode={mode} />;
}

function returnPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next?.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  const target = new URL(next, window.location.origin);
  return target.origin === window.location.origin && !target.pathname.startsWith("//")
    ? target.pathname + target.search + target.hash : null;
}

function Authentication({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [nextQuery, setNextQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const next = returnPath();
    if (next) setNextQuery(`?next=${encodeURIComponent(next)}`);
  }, []);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const email = String(form.get("email")).trim(), password = String(form.get("password"));
      if (mode === "register") await api.post("/auth/register", {
        email, password, full_name: String(form.get("full_name")).trim(),
        phone: String(form.get("phone")).trim(), address: String(form.get("address")).trim(),
      }, { auth: false });
      const { data } = await authApi.login(email, password);
      setTokens(data.access_token, data.refresh_token);
      const { data: current } = await authApi.me();
      if (isStaff(current)) {
        const destination = current.permissions.includes("catalog:write") ? "/admin/productos"
          : current.permissions.includes("orders:read") ? "/admin/pedidos" : "/admin/existencias";
        router.push(destination);
      } else {
        router.push(returnPath() ?? "/mi-cuenta");
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return <LoginPresentation key={mode} mode={mode} busy={busy} error={error} nextQuery={nextQuery} onSubmit={authenticate} />;
}
