import {fileURLToPath} from "node:url";
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  ...(process.env.DOCKER_BUILD === "1" ? { experimental: { cpus: 1 } } : {}),
  reactStrictMode: true,
  webpack(config) {
    // Estos paquetes publican solo la condición browser; las rutas explícitas
    // permiten compilar también el contenedor del panel en Next SSR.
    for (const mode of ["webhid", "webserial"]) {
      config.resolve.alias[`@point-of-sale/${mode}-barcode-scanner$`] = fileURLToPath(new URL(`./node_modules/@point-of-sale/${mode}-barcode-scanner/dist/${mode}-barcode-scanner.esm.js`, import.meta.url));
    }
    return config;
  },
  images: { remotePatterns: [] },
  async rewrites() {
    // En Vercel el vercel.json raiz enruta /api al servicio backend.
    if (process.env.VERCEL) return [];
    const backend = (process.env.BACKEND_DEV_URL ?? "http://127.0.0.1:8000").replace(/\/+$/, "");
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
