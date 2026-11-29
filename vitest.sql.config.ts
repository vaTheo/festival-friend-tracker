// SQL integration tests against a throwaway Postgres 17 container (004 R15).
import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/sql/**/*.test.ts'],
    globalSetup: 'tests/sql/global-setup.ts',
    // One container for the run; files create their own database but run one after another.
    fileParallelism: false,
  },
})
