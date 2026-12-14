import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import brand from "./brand.json" with { type: "json" };

function brandHtml(): Plugin {
  return {
    name: "brand-html",
    transformIndexHtml(html) {
      return html.replaceAll("__PRODUCT_NAME__", brand.productName).replaceAll("__TAGLINE__", brand.tagline);
    },
  };
}

const base = process.env.VITE_BASE ?? "/desk/";
const basePath = base.endsWith("/") ? base : `${base}/`;

export default defineConfig({
  base: basePath,
  server: { host: "127.0.0.1", port: 5173 },
  preview: { host: "127.0.0.1", port: 4173 },
  plugins: [
    react(),
    tailwindcss(),
    brandHtml(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/*.png", "samples/*.svg", "apple-touch-icon.png"],
      manifest: {
        name: brand.productName,
        short_name: brand.productName,
        description: brand.tagline,
        start_url: basePath,
        scope: basePath,
        display: "standalone",
        background_color: "#f4f6f8",
        theme_color: "#0b1f3a",
        lang: "en",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          {
            src: "icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        navigateFallback: `${basePath}index.html`,
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2,webmanifest}"],
      },
    }),
  ],
});
