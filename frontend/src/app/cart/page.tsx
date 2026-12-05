import type { Metadata } from "next";
import Storefront from "@/components/storefront/Storefront";

export const metadata: Metadata = {
  title: { absolute: "Mi Carrito | Natzumi & Mathias" },
  description: "Revisa tu selección de ropa infantil y consulta tu pedido por WhatsApp.",
  robots: { index: false, follow: true },
};

export default function CartPage() {
  return <Storefront view="cart" />;
}
