import path from "node:path";
import { defineConfig } from "vitest/config";

// Mirrors tsconfig.json's "@/*" -> "./src/*" path alias so source files
// that import via "@/..." (the app's normal convention) resolve the same
// way under Vitest as they do under Next.js.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    server: {
      deps: {
        // `next-auth` (ESM) does `import { NextRequest } from "next/server"`.
        // `next`'s package.json has no "exports" map, so that deep import
        // only resolves via bundler-style extension-less lookup (which
        // Next's own webpack/turbopack build provides). Left externalized,
        // Vitest loads `next-auth` through Node's native ESM loader, which
        // requires an exact file match and fails with "Cannot find module
        // '.../next/server'". Inlining `next-auth` and `next` routes them
        // through Vite's resolver instead, which does support extension-less
        // resolution, so `import { auth } from "@/auth"` (and anything that
        // transitively imports it, e.g. src/lib/scope.ts) can be imported
        // from test files without a real Next.js server around it.
        inline: [/next-auth/, /^next$/],
      },
    },
  },
});
