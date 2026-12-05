"use client";

import Link from "next/link";
import PasswordForm from "./PasswordForm";
import OwnerIcon from "./OwnerIcon";
import { AvatarPicker } from "../profile/AvatarPicker";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { roleLabel } from "@/lib/session";
import { useAdmin } from "./AdminSession";
import admin from "./Admin.module.css";
import styles from "./Profile.module.css";

const responsibilities = [
  { href: "/admin/usuarios", permission: "users:read", icon: "users", title: "Usuarios y auditoría", description: "Revisa quién tiene acceso y consulta el registro de operaciones según tus permisos." },
  { href: "/admin/inventario/movimientos", permission: "inventory:read", icon: "layers", title: "Movimientos de inventario", description: "Consulta entradas, salidas y ajustes de stock de las prendas." },
  { href: "/admin/produccion", permission: "production:read", icon: "shirt", title: "Seguimiento de producción", description: "Revisa el avance de las confecciones y sus lotes." },
  { href: "/admin/pedidos", permission: "orders:read", icon: "orders", title: "Pedidos y ventas", description: "Consulta pedidos, cobros e historial de ventas." },
];

export default function Profile() {
  const user = useAdmin();
  const isDirection = user.roles.some(role => role === "DUENO" || role === "ADMIN");

  const avatar = user.avatar_id ? <ProfileAvatar id={user.avatar_id} size={104} /> : (
    <span className={styles.avatar} aria-hidden="true">
      {user.full_name.trim().slice(0, 1).toLocaleUpperCase("es")}
    </span>
  );

  if (!isDirection) {
    return <div>
      <div className={admin.profileBanner}>
        {avatar}
        <h1>{user.full_name}</h1><p style={{ color: "white" }}>{roleLabel(user)} · Sesión activa</p>
        <span>{user.username ?? user.email}</span>
      </div>
      <AvatarPicker avatarId={user.avatar_id} />
      <PasswordForm />
    </div>;
  }

  const shortcuts = responsibilities.filter(item => user.permissions.includes(item.permission));
  return <div className={styles.page}>
    <nav className={styles.breadcrumb} aria-label="Ruta del perfil">
      <Link href="/admin">Panel de gestión</Link><span aria-hidden="true">›</span><strong aria-current="page">Mi perfil</strong>
    </nav>
    <header className={styles.hero}>
      {avatar}
      <div><h1>Mi perfil</h1><p>{user.full_name} · {roleLabel(user)}</p></div>
      <span className={styles.active}><i aria-hidden="true" /> Sesión activa</span>
    </header>

    <div className={styles.grid}>
      <section className={styles.card} aria-labelledby="profile-account">
        <h2 id="profile-account"><OwnerIcon name="users" /> Datos de la cuenta</h2>
        <dl className={styles.details}>
          <div><dt>Nombre</dt><dd>{user.full_name}</dd></div>
          <div><dt>Usuario</dt><dd>{user.username || "Sin nombre de usuario"}</dd></div>
          <div><dt>Correo registrado</dt><dd>{user.email}</dd></div>
          <div><dt>Perfil</dt><dd>{roleLabel(user)}</dd></div>
        </dl>
        <AvatarPicker avatarId={user.avatar_id} />
      </section>
      <div className={styles.security}><PasswordForm /></div>
    </div>

    {shortcuts.length > 0 && <section className={styles.management} aria-labelledby="profile-management">
      <h2 id="profile-management">Supervisión del negocio</h2>
      <div className={styles.links}>
        {shortcuts.map(item => <Link key={item.href} href={item.href} className={styles.shortcut}>
          <span className={styles.shortcutIcon}><OwnerIcon name={item.icon} /></span>
          <div><strong>{item.title}</strong><small>{item.description}</small></div>
          <span aria-hidden="true" className={styles.arrow}>→</span>
        </Link>)}
      </div>
    </section>}
  </div>;
}
