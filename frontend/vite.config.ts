import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// `npm run build:demo` produces one self-contained HTML file (demo mode, no backend).
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "demo" ? [viteSingleFile()] : [])],
  server: { proxy: { "/api": "http://localhost:8000" } },
  build: { outDir: mode === "demo" ? "dist-demo" : "dist" },
}));
