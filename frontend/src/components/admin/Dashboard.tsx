"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { errorMessage, money, type Overview } from "@/lib/operations";
import { useAdmin } from "./AdminSession";
import MonthlySalesChart from "./MonthlySalesChart";
import OwnerDashboard from "./OwnerDashboard";
import styles from "./Admin.module.css";

export default function Dashboard() {
  const user = useAdmin();
  const isOwner = user.roles.includes("DUENO");
  const owner = !isOwner && user.permissions.includes("reports:read");
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!owner) return;
    let active = true;
    api.get<Overview>("/reports/overview").then(({ data }) => {
      if (active) setData(data);
    }).catch(cause => { if (active) setError(errorMessage(cause)); });
    return () => { active = false; };
  }, [owner]);

  if (isOwner) return <OwnerDashboard />;

  return <div>
    <div className={styles.heading}>
      <div><h1>Bienvenido, {user.full_name}</h1>
        <p>{owner ? "Información real para decidir los próximos pasos del negocio." : "Estas son las operaciones disponibles para tu perfil."}</p>
      </div>
      {user.permissions.includes("production:write") && <Link className={styles.primary} href="/admin/produccion">+ Nueva confección</Link>}
    </div>
    {owner && error && <div className={styles.error} role="alert">{error}</div>}
    {owner && !data && !error && <p role="status">Cargando resumen…</p>}
    {owner && data && <div className={styles.metrics}>
      {[
        ["Ventas confirmadas", money(data.sales_total ?? 0)],
        ["Pedidos pendientes", data.pending_orders ?? 0],
        ["Clientes", data.customers ?? 0],
        ["Unidades en almacén", data.stock_units ?? 0],
      ].map(([label, value]) => <article className={styles.metric} key={label}><small>{label}</small><strong>{value}</strong></article>)}
    </div>}
    <div className={styles.grid}>
      {owner && data && <>
        <section className={styles.card}>
          <h2>Ventas por mes</h2>
          <p>Se contabilizan ventas confirmadas. No incluye pedidos pendientes.</p>
          <MonthlySalesChart monthly={data.monthly} />
        </section>
        <section className={styles.card}>
          <h2>Producción y materiales</h2>
          <div className={styles.metrics} style={{ gridTemplateColumns: "1fr 1fr" }}>
            {[
              ["Confecciones activas", data.active_production ?? 0],
              ["Tela disponible", `${data.fabric_meters ?? 0} m`],
              ["Merma registrada", `${data.waste_meters ?? 0} m`],
              ["Retazos recuperados", `${data.remnant_meters ?? 0} m`],
            ].map(([label, value]) => <div key={label}><small className="block">{label}</small><strong>{value}</strong></div>)}
          </div>
          <p>Compras de tela recibidas: {money(data.purchases_total ?? 0)}. Este importe no representa utilidad.</p>
        </section>
        <section className={`${styles.card} self-start`}>
          <h2>Prendas más vendidas</h2>
          {data.top_products.length ? data.top_products.map(product => <div key={product.name} style={{ marginBottom: 16 }}>
            <div className={styles.actions}><strong>{product.name}</strong><span>{product.quantity} unidades · {money(product.total)}</span></div>
            <div className={styles.progress}><span style={{ width: `${product.quantity / Math.max(...data.top_products.map(item => item.quantity), 1) * 100}%` }} /></div>
          </div>) : <div className={styles.empty}><strong className="text-2xl text-ink-900">0</strong> prendas vendidas</div>}
        </section>
      </>}
      <section className={styles.card}>
        <h2>Accesos rápidos</h2>
        <div className={styles.form}>
          {[
            ["sales:write", "/admin/caja", "Registrar venta"],
            ["production:read", "/admin/produccion", "Ver confecciones"],
            ["inventory:read", "/admin/inventario", "Consultar almacén"],
            ["orders:read", "/admin/pedidos", "Gestionar pedidos"],
            ["users:write", "/admin/usuarios", "Crear cuenta de personal"],
            ["reports:read", "/admin/clientes", "Consultar clientes y compras"],
          ].filter(([permission, href]) => user.permissions.includes(permission) && (href !== "/admin/inventario" || user.can_access_warehouse))
            .map(([, href, label]) => <Link key={href} className={styles.secondary} href={href}>{label} →</Link>)}
        </div>
      </section>
    </div>
  </div>;
}
