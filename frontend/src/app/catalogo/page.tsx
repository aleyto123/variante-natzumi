import type { Metadata } from "next";
import Storefront from "@/components/storefront/Storefront";

export const metadata: Metadata = {
  title: { absolute: "Catálogo | Natzumi & Mathias" },
  description: "Explora ropa infantil para niñas y niños. Filtra por género, categoría, talla y precio, y prepara tu selección para consultar por WhatsApp.",
};

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ genero?: string | string[]; buscar?: string | string[] }> }) {
  const { genero, buscar } = await searchParams;
  const gender = genero === "girls" || genero === "boys" ? genero : "all";
  const query = typeof buscar === "string" ? buscar : buscar?.[0] ?? "";
  return <Storefront view="catalog" initialGender={gender} initialQuery={query} />;
}
