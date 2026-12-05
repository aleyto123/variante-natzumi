"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, catalogApi, ApiClientError } from "@/lib/api";
import type { Category } from "@/types";
import { useAdmin } from "@/components/admin/AdminSession";
import OwnerIcon from "@/components/admin/OwnerIcon";
import styles from "./Categories.module.css";

type CategoryRow = Category & { product_count: number; image_url: string | null };

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function slugify(value: string) {
  return normalize(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function AdminCategoriasPage() {
  const canWrite = useAdmin().permissions.includes("catalog:write");
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setLoadError("");
      try {
        const rows: CategoryRow[] = [];
        let page = 1;
        let pages = 1;
        do {
          const { data, meta } = await api.get<CategoryRow[]>(`/categories?with_products=true&page_size=100&page=${page}`, { signal: controller.signal });
          rows.push(...data);
          pages = meta.total_pages ?? 1;
          page++;
        } while (page <= pages && !controller.signal.aborted);
        if (!controller.signal.aborted) setCategories(rows);
      } catch (cause) {
        if (!controller.signal.aborted) setLoadError(cause instanceof ApiClientError ? cause.message : "No se pudo cargar el catálogo.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [reload]);

  function resetForm() {
    setEditing(null);
    setName("");
    setSlug("");
  }

  function merge(data: Category) {
    setCategories(previous => previous.some(row => row.id === data.id)
      ? previous.map(row => row.id === data.id ? { ...row, ...data } : row)
      : [...previous, { ...data, product_count: 0, image_url: null }]);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canWrite) return;
    setError("");
    setMessage("");
    const body = { name: name.trim(), slug: slug.trim() || slugify(name) };
    if (!body.name || !body.slug) {
      setError("Ingresa un nombre y un slug válido.");
      return;
    }
    setBusy(true);
    try {
      const { data } = editing
        ? await catalogApi.updateCategory(editing.id, body)
        : await catalogApi.createCategory({ ...body, is_active: true });
      merge(data);
      setMessage(editing ? "Categoría actualizada." : "Categoría creada.");
      resetForm();
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : "No se pudo guardar la categoría.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(row: CategoryRow) {
    if (busy || !canWrite) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { data } = await catalogApi.updateCategory(row.id, { is_active: !row.is_active });
      merge(data);
      setMessage(data.is_active ? "Categoría activada." : "Categoría desactivada.");
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : "No se pudo actualizar el estado.");
    } finally {
      setBusy(false);
    }
  }

  const active = categories.filter(row => row.is_active).length;
  const query = normalize(search);
  const visible = categories.filter(row =>
    (status === "all" || row.is_active === (status === "active")) &&
    normalize(`${row.name} ${row.slug}`).includes(query)
  ).sort((a, b) => a.name.localeCompare(b.name, "es"));

  return <div className={styles.page}>
    <header className={styles.hero}>
      <nav className={styles.breadcrumb} aria-label="Ruta de categorías"><Link href="/admin"><OwnerIcon name="home" />Panel de Gestión</Link><span aria-hidden="true">›</span><Link href="/admin/productos">Productos</Link><span aria-hidden="true">›</span><strong aria-current="page">Categorías</strong></nav>
      <div className={styles.title}><span><OwnerIcon name="box" /></span><div><h1>Categorías</h1><p>Gestiona las categorías de productos de tu tienda infantil.</p></div></div>
      <div className={styles.rack} aria-hidden="true">
        {["casaca-sweet-girl", "polera-osito", "vestido-mariposa"].map(item => <div key={item}><Image src={`/products/floating/${item}.webp`} alt="" fill sizes="105px" /></div>)}
      </div>
      <section className={styles.metrics} aria-label="Resumen de categorías">
        {([["Total de categorías", categories.length], ["Categorías activas", active], ["Categorías inactivas", categories.length - active]] as const).map(([label, value]) =>
          <article key={label}><span><OwnerIcon name="layers" /></span><div>{label}<strong>{loading || loadError ? "—" : value}</strong></div></article>
        )}
      </section>
    </header>

    <section className={styles.panel} aria-label="Administrar categorías">
      {canWrite && <form className={styles.form} onSubmit={save}>
        <h2><span aria-hidden="true">{editing ? "✎" : "⊞"}</span> {editing ? `Editar ${editing.name}` : "Crear nueva categoría"}</h2>
        <label>Nombre <span className="sr-only">(obligatorio)</span>
          <input ref={nameInput} required maxLength={120} value={name} onChange={event => setName(event.target.value)} placeholder="Ej. Casacas · Niñas" />
        </label>
        <label>Slug (opcional)
          <input maxLength={140} value={slug} onChange={event => setSlug(event.target.value)} placeholder={slugify(name) || "Ej. girls-casacas"} />
        </label>
        <div className={styles.actions}>
          <button className={styles.primary} disabled={loading || !!loadError || busy}>{editing ? "Guardar cambios" : "＋ Agregar categoría"}</button>
          {editing && <button type="button" className={styles.outline} disabled={busy} onClick={resetForm}>Cancelar</button>}
        </div>
      </form>}
      {loadError && <p className={styles.error} role="alert">{loadError} <button onClick={() => setReload(value => value + 1)}>Reintentar</button></p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.success} role="status">{message}</p>}

      <div className={styles.filters}>
        <label className={styles.search}><OwnerIcon name="search" /><input aria-label="Buscar categorías" placeholder="Buscar categorías…" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <select aria-label="Estado de categoría" value={status} onChange={event => setStatus(event.target.value)}>
          <option value="all">Todas las categorías</option><option value="active">Activas</option><option value="inactive">Inactivas</option>
        </select>
        <span className={styles.count} aria-live="polite">{loading || loadError ? "—" : visible.length} {visible.length === 1 ? "categoría" : "categorías"}</span>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table} aria-busy={loading}>
          <thead><tr><th>Categoría</th><th>Slug</th><th>Estado</th><th>Productos</th>{canWrite && <th>Acciones</th>}</tr></thead>
          <tbody>
            {loading || loadError || !visible.length ? <tr><td colSpan={canWrite ? 5 : 4} className={styles.empty}>{loading ? "Cargando categorías…" : loadError ? "No se pudo cargar el listado." : "No se encontraron categorías."}</td></tr> :
              visible.map(row => <tr key={row.id}>
                <td><div className={styles.category}>
                  <span className={styles.photo}>{row.image_url ? <Image src={row.image_url} alt="" fill unoptimized sizes="46px" /> : <OwnerIcon name="shirt" />}</span><strong>{row.name}</strong>
                </div></td>
                <td><code>{row.slug}</code></td>
                <td><span className={styles.status} data-active={row.is_active}>{row.is_active ? "✓ Activa" : "Inactiva"}</span></td>
                <td>{row.product_count} {row.product_count === 1 ? "producto" : "productos"}</td>
                {canWrite && <td><div className={styles.actions}>
                  <button className={styles.outline} aria-label={`Editar ${row.name}`} disabled={busy} onClick={() => {
                    setEditing(row);
                    setName(row.name);
                    setSlug(row.slug);
                    setError("");
                    setMessage("");
                    nameInput.current?.focus();
                  }}>✎ Editar</button>
                  <button className={styles.outline} data-danger={row.is_active} aria-label={`${row.is_active ? "Desactivar" : "Activar"} ${row.name}`} disabled={busy} onClick={() => void toggle(row)}>{row.is_active ? "Desactivar" : "Activar"}</button>
                </div></td>}
              </tr>)
            }
          </tbody>
        </table>
      </div>
    </section>
  </div>;
}
