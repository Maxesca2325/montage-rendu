import { defineConfig } from "vite";

// L'éditeur réutilise directement src/ (format du projet, animations, composition Montage).
export default defineConfig({
  root: "editeur",
  base: "/",
  esbuild: { jsx: "automatic" },
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 2000 },
});
