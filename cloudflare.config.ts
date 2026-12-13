import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "agent-office",
    compatibilityDate: "2026-11-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint,
    assets: {
      // Unknown paths fall back to index.html so the web app can handle them;
      // anything under /api goes to the server code first.
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      // Bots, messages and settings live in this database. Locally it is a
      // file under .wrangler/; when deployed it is a Cloudflare D1 database.
      DB: bindings.d1({ name: "agent-office" }),
    },
  },
});
