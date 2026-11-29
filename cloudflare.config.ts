import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "smart-task-tracker",
    entrypoint: "./worker/src/index.js",
    compatibilityDate: "2026-11-29",
    assets: { runWorkerFirst: ["/api", "/api/*"] },
    observability: { enabled: true, traces: { enabled: true } },
  },
});
