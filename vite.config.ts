/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  // three is only reached through a lazy import: pre-bundled so the dev server never reloads mid-e2e (003 R20).
  optimizeDeps: { include: ['three'] },
  // dist/.vite/manifest.json feeds scripts/check-bundle.mjs (003 R17).
  build: { manifest: true },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/unit/setup.ts'],
    // Vitest blanks CSS by default; tokens.test.ts reads the real index.css source (003 R1).
    css: { include: [/\/src\/index\.css\?raw$/] },
  },
})
