"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authApi, clearTokens, getRefreshToken } from "@/lib/api";
import { isStaff, roleLabel, useSession } from "@/lib/session";
import {ScannerProvider} from "@/components/admin/ScannerConnection";
import { AdminContext } from "@/components/admin/AdminSession";
import styles from "@/components/admin/Admin.module.css";
import OwnerIcon from "@/components/admin/OwnerIcon";
import AdminHelp from "@/components/admin/AdminHelp";
import OwnerToolbar from "@/components/admin/OwnerToolbar";
import { ProfileAvatar } from "@/components/profile/ProfileAvatar";
import ownerStyles from "@/components/admin/OwnerShell.module.css";
const NAV = [
  ["/admin", "◈", "Resumen", ""], ["/admin/caja", "▣", "Punto de venta", "sales:write"],
  ["/admin/produccion", "✂", "Confecciones", "production:read"], ["/admin/corte", "✂", "Corte y mermas", "production:write"],
  ["/admin/escaner", "⌗", "Escáner", "inventory:read"], ["/admin/inventario", "◇", "Almacén", "inventory:read"],
  ["/admin/telas", "◉", "Telas y rollos", "production:read"], ["/admin/compras", "↗", "Proveedores y compras", "purchasing:read"],
  ["/admin/pedidos", "▤", "Pedidos y ventas", "orders:read"], ["/admin/clientes", "♧", "Clientes", "reports:read"],
  ["/admin/precios", "S/", "Precios", "pricing:write"],
  ["/admin/productos", "▦", "Productos", "catalog:write"], ["/admin/categorias", "▥", "Categorías", "catalog:write"],
  ["/admin/etiquetas", "▥", "Impresión de etiquetas", "catalog:write"],
  ["/admin/usuarios", "♧", "Usuarios y auditoría", "users:read"], ["/admin/perfil", "○", "Mi perfil", ""],
  ["/admin/existencias", "◇", "Existencias", "inventory:read"],
];
const OWNER_NAV: Record<string, [string, string]> = {
  "/admin": ["Resumen", "home"], "/admin/caja": ["Ventas", "cart"],
  "/admin/pedidos": ["Pedidos", "orders"], "/admin/produccion": ["Producción", "shirt"],
  "/admin/inventario": ["Inventario", "layers"], "/admin/clientes": ["Clientes", "users"],
  "/admin/productos": ["Productos", "shirt"], "/admin/categorias": ["Categorías", "box"],
  "/admin/compras": ["Proveedores", "bag"],
  "/admin/telas": ["Telas y rollos", "fabric"], "/admin/corte": ["Corte y mermas", "scissors"],
  "/admin/escaner": ["Escáner", "scan"], "/admin/usuarios": ["Usuarios y auditoría", "users"],
  "/admin/existencias": ["Existencias", "layers"],
};
const EXPO_NAV = NAV.filter(([href]) => [
  "/admin/productos", "/admin/categorias", "/admin/usuarios", "/admin/existencias", "/admin/pedidos", "/admin/perfil",
].includes(href));
export default function AdminLayout({children}:{children:React.ReactNode}) {
  const {user,loading}=useSession(); const router=useRouter();const pathname=usePathname();
  useEffect(()=>{if(!loading && !user) router.replace("/login?next=/admin");else if(!loading && user && !isStaff(user)) router.replace("/mi-cuenta");},[loading,user,router]);
  async function logout(){try {const token=getRefreshToken();if(token) await authApi.logout(token);}catch{}finally{clearTokens();router.replace("/login");}}
  if(loading) return <main className="grid min-h-screen place-items-center">Verificando tu sesión…</main>;
  if(!user || !isStaff(user)) return null;
  const current=NAV.find(([href])=>href!=="/admin" && pathname.startsWith(href));
  const canOpen = (href: string, permission: string) =>
    EXPO_NAV.some(([path]) => path === href) && (!permission || user.permissions.includes(permission));
  const forbidden = current && !canOpen(current[0], current[3]);
  const level=user.roles.some(r=>["DUENO","ADMIN"].includes(r))?3:user.roles.includes("VENDEDOR")?1:2;
  const ownerTheme = user.roles.includes("DUENO");
  const ownerOrder = Object.keys(OWNER_NAV);
  const navigation = ownerTheme
    ? EXPO_NAV
      .sort((a, b) => (ownerOrder.indexOf(a[0]) < 0 ? 100 : ownerOrder.indexOf(a[0])) - (ownerOrder.indexOf(b[0]) < 0 ? 100 : ownerOrder.indexOf(b[0])))
    : EXPO_NAV;
  return <AdminContext.Provider value={user}><ScannerProvider><div className={`${styles.shell} ${ownerTheme ? ownerStyles.shell : ""}`}>
    <aside className={`${styles.sidebar} ${ownerTheme ? ownerStyles.sidebar : ""}`}><Link className={`${styles.brand} ${ownerTheme ? ownerStyles.brand : ""}`} href="/admin"><span aria-hidden="true"><Image src="/icon.png" alt="" width={40} height={40} className="rounded-full" unoptimized /></span><div><strong>{ownerTheme ? <>Natzumi <em>&amp; Mathias</em></> : "Natzumi & Mathias"}</strong><small>{ownerTheme ? "ROPA INFANTIL" : "Panel de gestión"}</small></div></Link>
    <nav aria-label="Módulos del panel">{navigation.filter(([href, , , permission]) => canOpen(href, permission)).map(([href,icon,label])=><Link href={href} key={href} aria-current={(href==="/admin"?pathname===href:pathname.startsWith(href))?"page":undefined}><span aria-hidden="true">{ownerTheme ? <OwnerIcon name={OWNER_NAV[href]?.[1] ?? "box"} /> : icon}</span>{ownerTheme ? OWNER_NAV[href]?.[0] ?? label : label}</Link>)}</nav>
      <footer className={styles.sidebarFooter}>
        <AdminHelp pathname={pathname} canOpen={canOpen} />
        {!ownerTheme && <Link href="/">← Volver a la tienda</Link>}
      </footer>
    </aside>
    <div className={styles.body}><header className={`${styles.topbar} ${ownerTheme ? ownerStyles.topbar : ""}`}>{ownerTheme ? <><span className={ownerStyles.panelLabel}>Panel de Gestión</span><OwnerToolbar name={user.full_name} avatarId={user.avatar_id} onLogout={logout} /></> : <><div><span className={styles.badge}>N{level} · {roleLabel(user)}</span></div><div><strong>{user.full_name}</strong>{user.avatar_id ? <ProfileAvatar id={user.avatar_id} size={56} /> :
      <span className={styles.avatar} aria-hidden="true">{user.full_name[0]?.toUpperCase()}</span>}<button onClick={logout}>Salir</button></div></>}</header>
    <main className={`${styles.main} ${styles.workspace} ${ownerTheme ? ownerStyles.main : ""}`}>{forbidden?<section className={styles.card}><h1>Acceso restringido</h1><p>Tu perfil no tiene acceso a este módulo.</p><Link href="/admin">Volver al panel</Link></section>:children}</main></div>
  </div></ScannerProvider></AdminContext.Provider>;
}
