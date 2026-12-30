import { defineConfig } from "vite";

/** Bundles the server next to the page, where Cloudflare Pages looks for it. */
export default defineConfig({
  publicDir: false,
  build: {
    target: "es2023",
    emptyOutDir: false,
    lib: { entry: "worker/index.ts", formats: ["es"], fileName: () => "_worker.js" },
  },
});
