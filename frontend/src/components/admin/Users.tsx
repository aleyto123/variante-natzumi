"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { errorMessage, type Staff } from "@/lib/operations";
import { useAdmin } from "./AdminSession";
import OwnerIcon from "./OwnerIcon";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import styles from "./Admin.module.css";
import team from "./Users.module.css";

type Audit = { id: number; actor_id: number | null; actor_name: string | null; action: string; target: string; detail: string; created_at: string };

const actionNames: Record<string, string> = {
  "demo.purchasing.seed": "Carga de compras de prueba", "demo.production.seed": "Carga de producción de prueba",
  "demo.owner_sales.seed": "Carga de ventas de prueba", "demo.owner_sales.reconcile": "Actualización de ventas de prueba",
  "production.negotiation": "Cotización de proveedor", "production.complete": "Producción completada",
  "account.register": "Cuenta registrada", "account.password": "Contraseña actualizada",
  "staff.create": "Usuario creado", "staff.update": "Usuario actualizado", "shop.order": "Pedido realizado", "sale.draft": "Venta iniciada",
};
function actionLabel(action: string) {
  return actionNames[action] ?? action.replace(/[._-]+/g, " ").replace(/^./, c => c.toLocaleUpperCase("es"));
}

const date = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", dateStyle: "short", timeStyle: "medium" });
const auditDay = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", day: "2-digit", month: "2-digit", year: "numeric" });
const auditTime = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", timeStyle: "medium" });

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function AuditDetail({ detail }: { detail: string }) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  if (!detail?.trim()) return <span aria-label="Sin detalle">—</span>;

  let formatted = detail;
  let incomplete = false;
  try {
    const value: unknown = JSON.parse(detail);
    if (value === null || typeof value !== "object") return <span>{detail}</span>;
    formatted = JSON.stringify(value, null, 2);
  } catch {
    if (!/^\s*(?:\{\s*"|\[\s*\{)/.test(detail)) return <span>{detail}</span>;
    incomplete = true;
  }

  const tokens = formatted.split(/("(?:[^"\\]|\\.)*"\s*:|"(?:[^"\\]|\\.)*")/g);

  async function copy() {
    try {
      await navigator.clipboard.writeText(detail);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  }

  return <div className={team.payload}>
    <pre tabIndex={0} aria-label={incomplete ? "Detalle estructurado incompleto" : "Detalle estructurado"}><code>{tokens.map((token, index) =>
      index % 2 === 0 ? token : <span key={index} className={token.endsWith(":") ? team.jsonKey : team.jsonString}>{token}</span>
    )}</code></pre>
    <button type="button" className={team.copy} onClick={() => void copy()} aria-label="Copiar detalle" title="Copiar detalle"><OwnerIcon name="copy" /></button>
    <span className={team.copyFeedback} role="status">{copyStatus === "copied" ? "Copiado" : copyStatus === "error" ? "No se pudo copiar" : ""}</span>
  </div>;
}

export default function Users() {
  const user = useAdmin();
  const canWrite = user.permissions.includes("users:write");
  const canAudit = user.permissions.includes("audit:read");
  const [rows, setRows] = useState<Staff[]>([]);
  const [events, setEvents] = useState<Audit[]>([]);
  const [tab, setTab] = useState<"users" | "audit">("users");
  const [search, setSearch] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditDate, setAuditDate] = useState("");
  const [auditAction, setAuditAction] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [auditError, setAuditError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setLoadError("");
    setAuditError("");
    const [staff, audit] = await Promise.allSettled([
      api.get<Staff[]>("/staff", { signal }),
      canAudit ? api.get<Audit[]>("/audit", { signal }) : Promise.resolve(null),
    ]);
    if (signal?.aborted) return;
    if (staff.status === "fulfilled") setRows(staff.value.data);
    else setLoadError(errorMessage(staff.reason));
    if (audit.status === "fulfilled") {
      const nextEvents = audit.value?.data ?? [];
      setEvents(nextEvents);
      setAuditDate(current => nextEvents.some(event => auditDay.format(new Date(event.created_at)) === current) ? current : "");
      setAuditAction(current => nextEvents.some(event => event.action === current) ? current : "");
    } else setAuditError(errorMessage(audit.reason));
    setLoading(false);
  }, [canAudit]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canWrite) return;
    setBusy(true);
    setError("");
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api.post("/staff", fields);
      setCreating(false);
      await load();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function update(row: Staff, patch: { is_active: boolean } | { role: string }) {
    if (busy || !canWrite || row.id === user.id || row.roles.some(role => role === "DUENO" || role === "ADMIN")) return;
    setBusy(true);
    setError("");
    try {
      await api.patch(`/staff/${row.id}`, patch);
      await load();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const activeCount = rows.filter(row => row.is_active).length;
  const query = normalize(search);
  const filteredRows = rows.filter(row =>
    normalize([row.full_name, row.username, ...row.roles].join(" ")).includes(query)
  );
  const showAudit = tab === "audit" && canAudit;
  const visibleLoadError = showAudit ? auditError : loadError;
  const eventRows = events.map(event => ({ ...event, day: auditDay.format(new Date(event.created_at)) }));
  const auditDates = [...new Set(eventRows.map(event => event.day))];
  const auditActions = [...new Set(events.map(event => event.action))].sort();
  const auditQuery = normalize(auditSearch);
  const filteredEvents = eventRows.filter(event =>
    (!auditDate || event.day === auditDate) && (!auditAction || event.action === auditAction) &&
    (!auditQuery || normalize([event.actor_name ?? "", actionLabel(event.action), event.action, event.target, event.detail].join(" ")).includes(auditQuery))
  );

  return <div className={team.page}>
    <header className={team.heading}>
      <span className={team.headingIcon}><OwnerIcon name="users" /></span>
      <div>
        <h1>Usuarios</h1>
        <p>Gestiona cuentas y permisos del equipo. {!loading && !loadError && `${activeCount} ${activeCount === 1 ? "cuenta activa" : "cuentas activas"}.`}</p>
      </div>
    </header>

    <div className={team.toolbar}>
      <div className={team.tabs} role="group" aria-label="Usuarios y auditoría">
        <button type="button" aria-pressed={!showAudit} onClick={() => setTab("users")}>Usuarios</button>
        {canAudit && <button type="button" aria-pressed={showAudit} onClick={() => { setTab("audit"); setCreating(false); }} disabled={busy}>Auditoría</button>}
      </div>
      {canWrite && <button type="button" className={team.primary} aria-expanded={creating} disabled={busy} onClick={() => { setTab("users"); setCreating(showAudit || !creating); setError(""); }}><span aria-hidden="true">＋</span> Nuevo usuario</button>}
    </div>

    {error && <p className={styles.error} role="alert">{error}</p>}
    {creating && canWrite && <section className={`${team.panel} ${team.create}`}>
      <h2>Nueva cuenta del equipo</h2>
      <form onSubmit={create}>
        <fieldset disabled={busy} className={styles.formRow}>
          <label>Nombre completo<input name="full_name" required minLength={2} maxLength={150} /></label>
          <label>Nombre de usuario<input name="username" required minLength={3} maxLength={100} autoComplete="off" /></label>
          <label>Correo<input name="email" type="email" required /></label>
          <label>Contraseña inicial<input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
          <label>Perfil<select name="role"><option value="VENDEDOR">Vendedor</option><option value="OPERADOR">Operador logístico</option></select></label>
        </fieldset>
        <div className={styles.actions}>
          <button type="submit" disabled={busy} className={team.primary}>{busy ? "Guardando…" : "Crear cuenta"}</button>
          <button type="button" disabled={busy} className={styles.secondary} onClick={() => { setCreating(false); setError(""); }}>Cancelar</button>
        </div>
      </form>
    </section>}

    <section className={team.panel} aria-label={showAudit ? "Registros de auditoría" : "Cuentas del equipo"} aria-busy={loading}>
      {showAudit ? <div className={team.auditToolbar}>
        <label className={team.search}>
          <OwnerIcon name="search" />
          <input type="search" placeholder="Buscar por usuario, acción o detalle…" aria-label="Buscar en auditoría" value={auditSearch} onChange={event => setAuditSearch(event.target.value)} />
        </label>
        <div className={team.auditFilters}>
          <label className={team.auditFilter}>
            <OwnerIcon name="calendar" />
            <select aria-label="Fecha de auditoría" value={auditDate} onChange={event => setAuditDate(event.target.value)}>
              <option value="">Todas las fechas</option>
              {auditDates.map(day => <option key={day} value={day}>{day}</option>)}
            </select>
          </label>
          <label className={team.auditFilter}>
            <OwnerIcon name="layers" />
            <select aria-label="Acción de auditoría" value={auditAction} onChange={event => setAuditAction(event.target.value)}>
              <option value="">Todas las acciones</option>
              {auditActions.map(action => <option key={action} value={action}>{actionLabel(action)}</option>)}
            </select>
          </label>
        </div>
      </div> : <label className={team.search}>
        <OwnerIcon name="search" />
        <input placeholder="Buscar por nombre, usuario o rol…" aria-label="Buscar usuarios" value={search} onChange={event => setSearch(event.target.value)} />
      </label>}
      {visibleLoadError && <p className={styles.error} role="alert">{visibleLoadError} <button type="button" className={styles.secondary} onClick={() => void load()}>Reintentar</button></p>}

      <div className={styles.tableWrap}>
        <table className={showAudit ? `${team.table} ${team.auditTable}` : team.table}>
          <thead>{showAudit ? <tr><th scope="col">Fecha</th><th scope="col">Usuario</th><th scope="col">Acción</th><th scope="col">Detalle</th></tr> :
            <tr><th>Cuenta</th><th>Perfil</th><th>Último acceso</th><th>Estado</th><th>Acciones</th></tr>}</thead>
          <tbody>
            {loading && <tr><td colSpan={showAudit ? 4 : 5} className={team.empty} role="status">{showAudit ? "Cargando auditoría…" : "Cargando cuentas…"}</td></tr>}
            {!loading && !visibleLoadError && (showAudit ? filteredEvents.length : filteredRows.length) === 0 &&
              <tr><td colSpan={showAudit ? 4 : 5} className={team.empty}>{showAudit && events.length ? "No hay registros para estos filtros." : showAudit ? "No hay operaciones registradas." : "No se encontraron cuentas."}</td></tr>}
            {!loading && !visibleLoadError && showAudit && filteredEvents.map(event => <tr key={event.id}>
              <td><time dateTime={event.created_at}>{event.day}<span className={team.auditTime}>{auditTime.format(new Date(event.created_at))}</span></time></td>
              <td><span className={team.auditBadge}>{event.actor_name || (event.actor_id == null ? "Sistema" : "Usuario no disponible")}</span></td>
              <td><span className={team.auditBadge}>{actionLabel(event.action)}</span></td>
              <td><AuditDetail detail={event.detail} /></td>
            </tr>)}
            {!loading && !visibleLoadError && !showAudit && filteredRows.map(row => {
              const isDirection = row.roles.some(role => role === "DUENO" || role === "ADMIN");
              return <tr key={row.id}>
                <td><div className={team.account}>
                  {row.avatar_id ? <ProfileAvatar id={row.avatar_id} size={58} /> :
                    <span className={team.avatar} aria-hidden="true">{row.full_name.trim().slice(0, 1).toLocaleUpperCase("es")}</span>}
                  <div><strong>{row.full_name}</strong><small>{row.username ?? row.email}{row.id === user.id ? " · Tú" : ""}</small></div>
                </div></td>
                <td><div className={team.roles}>{row.roles.map(role => <span key={role}>{role === "DUENO" ? "DUEÑO" : role}</span>)}</div></td>
                <td>{row.last_login_at ? <time dateTime={row.last_login_at}>{date.format(new Date(row.last_login_at))}</time> : "Sin acceso"}</td>
                <td><span className={team.state} data-active={row.is_active}>{row.is_active ? "Activa" : "Desactivada"}</span></td>
                <td>{isDirection ? <span className={team.direction}><span aria-hidden="true">♕</span> Cuenta de dirección</span> :
                  canWrite && row.id !== user.id ? <div className={team.rowActions}>
                    <button type="button" className={styles.secondary} disabled={busy} onClick={() => void update(row, { is_active: !row.is_active })}>{row.is_active ? "Desactivar" : "Activar"}</button>
                    <select aria-label={`Perfil de ${row.full_name}`} disabled={busy} value={row.roles.includes("OPERADOR") ? "OPERADOR" : "VENDEDOR"} onChange={event => void update(row, { role: event.target.value })}>
                      <option value="VENDEDOR">Vendedor</option><option value="OPERADOR">Operador</option>
                    </select>
                  </div> : "—"}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </section>
  </div>;
}
