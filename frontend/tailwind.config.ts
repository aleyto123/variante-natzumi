import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/features/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: { 500: "#e5533a", 600: "#d23a20", 700: "#b02d17" },
        ink: { 100: "#eceef2", 500: "#63728d", 700: "#40495e", 900: "#323745" },
      },
    },
  },
  plugins: [],
};

export default config;
