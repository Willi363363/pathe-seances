import { defineConfig } from "vitest/config";

/** Tests dans de vrais navigateurs. À lancer après un build : `npm run test:e2e`. */
export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  test: {
    include: ["tests/e2e/**/*.test.ts"],
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
