import type { Metadata } from "next";
import Storefront from "@/components/storefront/Storefront";

export const metadata: Metadata = {
  title: { absolute: "Envíos a todo el Perú | Natzumi & Mathias" },
  description:
    "Consulta los plazos de entrega, tarifas referenciales y recojo en Gamarra. Coordinamos tu envío por WhatsApp.",
};

export default function EnviosPage() {
  return <Storefront view="shipping" />;
}
