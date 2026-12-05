"use client";
import { createContext, useContext } from "react";
import type { CurrentUser } from "@/types";
export const AdminContext = createContext<CurrentUser | null>(null);
export function useAdmin() {
  const user=useContext(AdminContext);
  if (!user) throw new Error("Se requiere una sesión del panel.");
  return user;
}
