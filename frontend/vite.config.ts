import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // Stessa origine in dev: il backend FastAPI resta su :8000, niente CORS
      "/api": "http://localhost:8000",
    },
  },
  test: {
    environment: "node",
  },
});
