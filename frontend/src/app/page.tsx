import type { Metadata } from "next";
import Storefront from "@/components/storefront/Storefront";

export const metadata: Metadata = {
  title: { absolute: "Natzumi & Mathias | Ropa Infantil" },
  description: "Ropa para niñas y niños desde Gamarra, Lima. Descubre Natzumi y Mathias: diseños divertidos, tallas 4 al 12 y envíos a todo el Perú.",
  openGraph: {
    title: "Natzumi & Mathias — Pequeñas prendas, grandes sonrisas",
    description: "Descubre nuestra colección de ropa infantil para niñas y niños.",
    locale: "es_PE",
    type: "website",
  },
};

export default function HomePage() {
  return <Storefront />;
}
