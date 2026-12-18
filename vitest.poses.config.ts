// 020 R3: the pose record and the material order, run by scripts/poses.mjs (`npm run poses [-- --write]`).
import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/scenes/pose-record.ts', 'tests/unit/scenes/material-order.ts'],
  },
})
