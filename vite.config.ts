import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  base: "./",
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) {
            return;
          }
          if (
            id.includes("react-dom") ||
            id.includes("/react/") ||
            id.includes("\\react\\") ||
            id.includes("scheduler")
          ) {
            return "react-vendor";
          }
          if (id.includes("lucide-react")) {
            return "icons";
          }
          if (
            id.includes("react-syntax-highlighter") ||
            id.includes("refractor") ||
            id.includes("prismjs") ||
            id.includes("highlight.js") ||
            id.includes("lowlight")
          ) {
            return "syntax";
          }
          if (
            id.includes("react-markdown") ||
            id.includes("remark") ||
            id.includes("mdast") ||
            id.includes("micromark") ||
            id.includes("unist") ||
            id.includes("hast") ||
            id.includes("property-information") ||
            id.includes("vfile") ||
            id.includes("unified") ||
            id.includes("decode-named-character-reference") ||
            id.includes("character-entities") ||
            id.includes("devlop") ||
            id.includes("comma-separated-tokens") ||
            id.includes("space-separated-tokens") ||
            id.includes("trim-lines") ||
            id.includes("style-to-object") ||
            id.includes("style-to-js") ||
            id.includes("inline-style-parser") ||
            id.includes("html-url-attributes") ||
            id.includes("estree-util") ||
            id.includes("extend") ||
            id.includes("bail") ||
            id.includes("trough") ||
            id.includes("ccount") ||
            id.includes("escape-string-regexp") ||
            id.includes("markdown-table") ||
            id.includes("zwitch") ||
            id.includes("longest-streak")
          ) {
            return "markdown";
          }
        },
      },
    },
  },
});
