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
  },
});
