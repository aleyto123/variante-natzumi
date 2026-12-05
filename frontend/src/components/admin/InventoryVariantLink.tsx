import Image from "next/image";
import Link from "next/link";
import type { InventoryVariant } from "@/types";

export default function InventoryVariantLink({ variant, variantId }: {
  variant: InventoryVariant | null; variantId: number;
}) {
  return <Link href={`/admin/inventario/variante/${variantId}`}
    className="flex items-center gap-3 rounded-lg text-ink-900 hover:text-brand-600">
    {variant?.image_url && <Image src={variant.image_url} alt="" width={56} height={64}
      unoptimized className="h-16 w-14 shrink-0 rounded-lg bg-ink-50 object-contain" />}
    <span className="min-w-0">
      <span className="flex flex-wrap items-center gap-2">
        <strong>{variant?.product_name ?? "Prenda no disponible"}</strong>
        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700">Variante</span>
      </span>
      {variant && <span className="mt-1 block text-sm text-ink-500">
        Talla {variant.size} · {variant.color}
      </span>}
    </span>
  </Link>;
}
