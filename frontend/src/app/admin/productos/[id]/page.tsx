"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import ProductForm from "@/components/admin/ProductForm";
import VariantsEditor from "@/components/admin/VariantsEditor";
import ProductImages from "@/components/admin/ProductImages";
import { catalogApi } from "@/lib/api";
import type { ProductDetail } from "@/types";

export default function EditarProductoPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!Number.isInteger(id) || id <= 0) {
      setLoading(false);
      return;
    }
    catalogApi
      .getProduct(id)
      .then(({ data }) => setProduct(data))
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return <p className="text-ink-400">Cargando…</p>;
  }

  if (!product) {
    return (
      <div>
        <p className="text-ink-500">Producto no encontrado.</p>
        <Link
          href="/admin/productos"
          className="mt-2 inline-block text-sm font-medium text-brand-600 hover:underline"
        >
          ← Volver a productos
        </Link>
      </div>
    );
  }

  return (
    <div>
      <Link
        href="/admin/productos"
        className="text-sm font-medium text-ink-500 hover:text-brand-600"
      >
        ← Productos
      </Link>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink-900">
        Editar producto
      </h1>

      <div className="mt-6">
        <ProductForm
          productId={product.id}
          initial={{
            sku: product.sku,
            name: product.name,
            description: product.description,
            category_id: product.category_id,
            is_active: product.is_active,
          }}
        />
      </div>

      <ProductImages productId={product.id} initial={product.images} variants={product.variants} />
      <VariantsEditor
        productId={product.id}
        initialVariants={product.variants}
      />
    </div>
  );
}
