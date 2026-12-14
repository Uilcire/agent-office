import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [react(), cloudflare()],
  server: {
    // Listen on the local network too, so a phone on the same Wi-Fi can open it.
    host: true,
    port: 5180,
    strictPort: true,
    // Let a GitHub Codespaces preview link (…-5180.app.github.dev) open the
    // app, so it can be tested from a phone with no computer nearby.
    allowedHosts: [".app.github.dev"],
  },
});
