import Link from "next/link";

/**
 * Navegación pública del storefront.
 * Server Component: sin estado ni JS innecesario (SEO + rendimiento).
 */
export default function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-ink-100 bg-white/90 backdrop-blur">
      <div className="container-app flex h-16 items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-500 text-sm font-bold text-white">
            LK
          </span>
          <span className="text-lg font-semibold tracking-tight text-ink-900">
            Línea Kids Matías
          </span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-ink-700 sm:flex">
          <Link href="/" className="transition hover:text-brand-600">
            Inicio
          </Link>
          <Link href="/catalogo" className="transition hover:text-brand-600">
            Catálogo
          </Link>
          <Link href="/contacto" className="transition hover:text-brand-600">
            Contacto
          </Link>
        </nav>

        <Link
          href="/admin"
          className="rounded-lg bg-ink-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-ink-700"
        >
          Acceso interno
        </Link>
      </div>
    </header>
  );
}
