import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: root + "/" },
      // @anchor-lang/core is CommonJS: the SDK's ESM build breaks on the named `BN` import under raw Node (PRD §6.6).
      { find: /^@pm-amm\/sdk\/math$/, replacement: path.join(root, "node_modules/@pm-amm/sdk/dist/math.cjs") },
      { find: /^@pm-amm\/sdk$/, replacement: path.join(root, "node_modules/@pm-amm/sdk/dist/index.cjs") },
    ],
  },
  test: { include: ["tests/**/*.test.ts"] },
});
