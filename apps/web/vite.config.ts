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
    // Busts the offline query cache when a new build ships.
    __APP_VERSION__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    {
      // The animated owl's styles, and the boot splash that plays before the app's JS loads.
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
      // The manifest is hand-written in public/manifest.webmanifest.
      manifest: false,
      // Registered from src/lib/pwa.ts so the app can offer "Reload to update".
      injectRegister: false,
      registerType: "prompt",
      includeAssets: [
        "favicon.svg",
        "apple-touch-icon.png",
        "manifest.webmanifest",
      ],
      workbox: {
        // The whole app shell is precached, so it opens with no connection.
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2,webmanifest}"],
        globIgnores: ["images/**"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api/, /^\/s\//],
        cleanupOutdatedCaches: true,
        // Draws reminder pushes and handles their taps (public/push-sw.js).
        importScripts: ["/push-sw.js"],
        // API data is kept offline by the app (IndexedDB), not the worker.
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
      // `ws` lets the chat socket (/api/chat/ws) through too.
      "/api": { target: API, changeOrigin: true, ws: true },
    },
  },
});
