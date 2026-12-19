import { resolve } from "node:path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: [["babel-plugin-react-compiler"]],
      },
    }),
  ],
  root: resolve(__dirname),
  base: "./",
  build: {
    outDir: resolve(__dirname, "../../out/webview"),
    emptyOutDir: true,
    sourcemap: "inline",
    minify: true,
    rollupOptions: {
      input: resolve(__dirname, "index.html"),
      output: {
        entryFileNames: "webview.js",
        assetFileNames: "assets/[name][extname]",
        inlineDynamicImports: true,
      },
    },
    watch: process.env.VITE_WATCH === "true" ? {} : undefined,
  },
  resolve: {
    alias: {
      "@": resolve(__dirname),
    },
  },
});
