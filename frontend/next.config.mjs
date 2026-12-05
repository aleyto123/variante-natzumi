import {fileURLToPath} from "node:url";
/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.VERCEL === "1" ? {} : { output: "standalone" }),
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
  async redirects() {
    return [{ source: "/admin", destination: "/admin/existencias", permanent: false }];
  },
  async rewrites() {
    const configuredBackend = process.env.BACKEND_URL ?? process.env.BACKEND_DEV_URL;
    if (process.env.VERCEL === "1" && !configuredBackend) {
      throw new Error("Configura BACKEND_URL en Vercel con la URL pública del servicio Express en Render.");
    }
    const backend = (configuredBackend ?? "http://127.0.0.1:8000").replace(/\/+$/, "");
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
