import { defineConfig } from 'vitest/config'
export default defineConfig({
  server: {
    host: 'localhost',
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**', '**/.tools/**'] },
  },
  worker: { format: 'es' },
  test: { include: ['tests/{unit,integration,golden}/**/*.test.ts'] },
  build: { target: 'es2022' },
})
