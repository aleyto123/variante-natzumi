"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import OwnerIcon from "./OwnerIcon";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import styles from "./OwnerShell.module.css";

type Result = { type: string; id: number; label: string; detail: string; href: string };
export default function OwnerToolbar({ name, avatarId, onLogout }: { name: string; avatarId?: number | null; onLogout: () => Promise<void> }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setResults([]); setError(false);
    if (query.trim().length < 2) { setLoading(false); return () => controller.abort(); }
    setLoading(true);
    const timer = setTimeout(() => {
      api.get<Result[]>(`/reports/search?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal }).then(({ data }) => { if (!controller.signal.aborted) setResults(data); }).catch(() => { if (!controller.signal.aborted) setError(true); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);
  return <div className={styles.tools}>
    <form className={styles.search} role="search" onSubmit={event => { event.preventDefault(); if (!loading && results[0]) { setOpen(false); router.push(results[0].href); } }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <OwnerIcon name="search" /><input value={query} onChange={event => { setQuery(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={event => { if (event.key === "Escape") setOpen(false); }} aria-label="Buscar en el panel" placeholder="Buscar productos, pedidos, clientes…" maxLength={100} autoComplete="off" />
      {open && query.trim().length >= 2 && <div className={styles.searchResults} aria-label="Resultados de búsqueda">{loading ? <p role="status">Buscando…</p> : error ? <p role="alert">No se pudo completar la búsqueda.</p> : !results.length ? <p role="status">No se encontraron resultados.</p> : results.map(result => <Link key={`${result.type}-${result.id}`} href={result.href} onClick={() => setOpen(false)}><small>{result.type}</small><strong>{result.label}</strong><span>{result.detail}</span></Link>)}</div>}
    </form>
    <Link className={styles.notifications} href="/admin/pedidos" aria-label="Consultar pedidos"><OwnerIcon name="bell" /></Link>
    <details className={styles.profile}><summary>{avatarId ? <ProfileAvatar id={avatarId} size={60} /> :
      <span className={styles.avatar} aria-hidden="true">{name[0]?.toUpperCase() ?? "D"}</span>}<span><strong>{name}</strong><small>Administrador</small></span><OwnerIcon name="chevron" /></summary><div><Link href="/admin/perfil">Mi perfil y permisos</Link><Link href="/">Ver la tienda</Link><button disabled={leaving} onClick={async () => { setLeaving(true); try { await onLogout(); } finally { setLeaving(false); } }}>{leaving ? "Cerrando sesión…" : "Cerrar sesión"}</button></div></details>
  </div>;
}
