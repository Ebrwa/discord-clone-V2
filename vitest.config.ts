import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Test environments are selected per-file via @vitest-environment docblock
// pragmas: convex-test suites (tests/convex/, tests/unit/authz.test.ts) use
// edge-runtime to match the Convex runtime; component tests use jsdom.
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    server: {
      deps: {
        inline: ["convex-test", "@convex-dev/auth"],
      },
    },
  },
});
