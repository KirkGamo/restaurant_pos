import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Builds into the Frappe app's public folder with FIXED filenames so
// www/restaurant-pos.html can reference them without a manifest step.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/assets/restaurant_pos/frontend/",
  build: {
    outDir: "../restaurant_pos/public/frontend",
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      output: {
        entryFileNames: "pos.js",
        chunkFileNames: "pos-[name].js",
        assetFileNames: (info) =>
          info.name?.endsWith(".css") ? "pos.css" : "assets/[name][extname]",
      },
    },
  },
  server: {
    port: 8080,
    proxy: {
      "/api": { target: "http://localhost:8000", changeOrigin: true },
      "/assets": { target: "http://localhost:8000", changeOrigin: true },
      "/socket.io": { target: "http://localhost:9000", ws: true },
    },
  },
});
