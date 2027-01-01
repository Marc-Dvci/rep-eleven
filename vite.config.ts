import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2023",
    // The server lets the page load fonts from its own files only, so none goes inside the stylesheet.
    assetsInlineLimit: 0,
    rollupOptions: {
      // The same names in every version, so that a page kept by a cache during a deployment still finds its files.
      output: { entryFileNames: "assets/[name].js", assetFileNames: "assets/[name][extname]" },
    },
  },
});
