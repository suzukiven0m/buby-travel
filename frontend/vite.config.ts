import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // stesso origine: il backend FastAPI resta su :8000, niente CORS
      '/api': 'http://localhost:8000',
    },
  },
  test: {
    environment: 'node',
  },
})
