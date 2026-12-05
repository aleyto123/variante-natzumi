import type { Metadata } from "next";
import Storefront from "@/components/storefront/Storefront";

export const metadata: Metadata = {
  title: { absolute: "Catálogo | Natzumi & Mathias" },
  description: "Explora ropa infantil para niñas y niños. Filtra por género, categoría, talla y precio, y prepara tu selección para consultar por WhatsApp.",
};

export default function CatalogPage({ searchParams }: { searchParams: { genero?: string | string[]; buscar?: string | string[] } }) {
  const gender = searchParams.genero === "girls" || searchParams.genero === "boys" ? searchParams.genero : "all";
  const query = typeof searchParams.buscar === "string" ? searchParams.buscar : searchParams.buscar?.[0] ?? "";
  return <Storefront view="catalog" initialGender={gender} initialQuery={query} />;
}
