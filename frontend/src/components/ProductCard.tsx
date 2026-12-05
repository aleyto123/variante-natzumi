import Link from "next/link";
import type { Product } from "@/types";

/**
 * Tarjeta de producto para la grilla del catálogo.
 * Server Component: recibe datos ya resueltos.
 */
export default function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      href={`/catalogo/${product.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-ink-100 bg-white transition hover:border-ink-200 hover:shadow-sm"
    >
      <div className="aspect-square w-full bg-ink-50" />

      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-ink-400">
          {product.sku}
        </p>
        <h3 className="mt-1 line-clamp-2 text-base font-semibold text-ink-900 group-hover:text-brand-600">
          {product.name}
        </h3>
        {product.description ? (
          <p className="mt-1 line-clamp-2 text-sm text-ink-500">
            {product.description}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
