import type { Metadata } from "next";
import Storefront from "@/components/storefront/Storefront";

export const metadata: Metadata = {
  title: { absolute: "Contacto | Natzumi & Mathias" },
  description:
    "Consúltanos por WhatsApp sobre stock, tallas, pedidos por mayor y envíos. Visítanos en Gamarra, La Victoria, previa coordinación.",
};

export default function ContactoPage() {
  return <Storefront view="contact" />;
}
