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
  build: {
    rolldownOptions: {
      external: [
        "onnxruntime-web",
        /^onnxruntime-web\/.*/,
      ],
    },
  },
  plugins: [
    react(),
    // SW disabled for diagnostics — re-enable VitePWA once spinner issue is isolated
    // VitePWA({
    //   registerType: "autoUpdate",
    //   ...
    // }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "api/**/*.test.js"],
    environmentMatchGlobs: [
      // Tests that mock browser APIs or Supabase client need jsdom
      ["src/lib/__tests__/shopVisibility.test.ts", "jsdom"],
      // Imports AdminTrafficTab.tsx, which transitively imports
      // supabaseClient.ts — that reads localStorage at module load time.
      ["src/components/admin/__tests__/AdminTrafficTab.test.ts", "jsdom"],
    ],
    coverage: {
      provider: "v8",
      include: [
        "src/lib/currency.ts",
        "src/lib/trackingUtils.ts",
        "src/lib/errorUtils.ts",
        "src/lib/dateUtils.ts",
        "src/lib/shopVisibility.ts",
        "src/lib/artistInvite.ts",
      ],
    },
  },
}));
