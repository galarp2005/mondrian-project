import { defineConfig } from "vitest/config";
import { compile } from "svelte/compiler";

export default defineConfig({
  plugins: [{
    name: "editor-component-tests",
    transform(source, id) {
      if (!id.endsWith(".svelte")) return;
      return compile(source, { filename: id, generate: "client", css: "injected", dev: true }).js;
    },
  }],
  resolve: { conditions: ["browser"] },
  test: { include: ["tests/**/*.test.js"] },
});
