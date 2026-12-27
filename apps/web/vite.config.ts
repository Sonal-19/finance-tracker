import { fileURLToPath, URL } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

import { OWL_CSS, OWL_SPLASH_SCRIPT } from "./src/lib/owl-anim";

const API = "http://localhost:4300";

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    {
      name: "owl-splash",
      transformIndexHtml: () => [
        { tag: "style", children: OWL_CSS, injectTo: "head" },
        {
          tag: "script",
          children: OWL_SPLASH_SCRIPT,
          injectTo: "body-prepend",
        },
      ],
    },
    VitePWA({
      manifest: false,
      injectRegister: false,
      registerType: "prompt",
      includeAssets: [
        "favicon.svg",
        "apple-touch-icon.png",
        "manifest.webmanifest",
      ],
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2,webmanifest}"],
        globIgnores: ["images/**"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api/, /^\/s\//, /^\/llms\.txt$/],
        cleanupOutdatedCaches: true,
        importScripts: ["/push-sw.js"],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.startsWith("/images/"),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "images", expiration: { maxEntries: 30 } },
          },
        ],
      },
    }),
  ],
  resolve: {
    dedupe: ["@tanstack/react-query", "react", "react-dom"],
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@api": fileURLToPath(new URL("../api/src", import.meta.url)),
      $: fileURLToPath(new URL("../api/src", import.meta.url)),
    },
  },
  server: {
    proxy: {
      "/api": { target: API, changeOrigin: true, ws: true },
    },
  },
});
