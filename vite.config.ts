/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

// https://vitejs.dev/config/
export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
  },
  optimizeDeps: {
    exclude: ["@imgly/background-removal"],
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "favicon.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png"],
      manifest: {
        name: "Artyssn - Handmade Marketplace",
        short_name: "Artyssn",
        description: "Discover unique handmade goods from independent artists",
        theme_color: "#2C3E4C",
        background_color: "#ffffff",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          {
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Precache JS/CSS/images only — NOT html.
        globPatterns: ["**/*.{js,css,ico,png,svg,woff2}"],
        // Disable the default NavigationRoute that serves index.html from the
        // precache. Without this, Workbox intercepts every navigation request
        // and returns the CACHED index.html, meaning users continue running old
        // JS after a deploy until they manually clear their browser cache.
        // NetworkFirst below handles navigation instead, so new deploys are
        // picked up on the next page load with a 3-second network timeout
        // fallback to cache for offline use.
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: {
              cacheName: "html-cache",
              networkTimeoutSeconds: 3,
            },
          },
          {
            // Supabase API calls — network only, no caching
            urlPattern: /^https:\/\/.*\.supabase\.co\//,
            handler: "NetworkOnly",
          },
          {
            // Supabase Storage images — cache with network fallback
            urlPattern: /^https:\/\/.*\.supabase\.co\/storage\//,
            handler: "CacheFirst",
            options: {
              cacheName: "supabase-images",
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 7 },
            },
          },
          {
            // Stripe — network only
            urlPattern: /^https:\/\/.*\.stripe\.com\//,
            handler: "NetworkOnly",
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/lib/currency.ts"],
    },
  },
}));
