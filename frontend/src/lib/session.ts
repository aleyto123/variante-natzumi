"use client";
import { useEffect, useState } from "react";
import { authApi, getAccessToken } from "./api";
import type { CurrentUser } from "@/types";

export const isStaff = (user: CurrentUser | null) => !!user?.roles.some(role => ["DUENO", "ADMIN", "VENDEDOR", "OPERADOR", "PRODUCCION", "INVENTARIO"].includes(role));
export const roleLabel = (user: CurrentUser) => user.roles.some(r => ["DUENO", "ADMIN"].includes(r)) ? "Dueño / Dirección" : user.roles.includes("VENDEDOR") ? "Vendedor" : isStaff(user) ? "Operador logístico" : "Cliente";
export function useSession() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    let version = 0;
    async function load() {
      const current = ++version;
      if (!getAccessToken()) { if (active) { setUser(null); setLoading(false); } return; }
      try { const { data } = await authApi.me(); if (active && current === version) setUser(data); }
      catch { if (active && current === version) setUser(null); }
      finally { if (active && current === version) setLoading(false); }
    }
    load(); window.addEventListener("nm-auth", load);
    return () => { active = false; window.removeEventListener("nm-auth", load); };
  }, []);
  return { user, loading };
}
