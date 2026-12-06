import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  publicDir: false, // public/ dilayani langsung oleh Express (mencegah duplikasi aset project besar)
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "web"),
      "@engine": path.resolve(__dirname, "src"),
    },
  },
  build: {
    outDir: "web-dist",
    emptyOutDir: true,
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three", "@react-three/fiber", "@remotion/three", "postprocessing"],
          remotion: ["remotion", "@remotion/player"],
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    allowedHosts: true,
  },
  preview: {
    host: "0.0.0.0",
    allowedHosts: true,
  },
  optimizeDeps: {
    exclude: [],
  },
});
