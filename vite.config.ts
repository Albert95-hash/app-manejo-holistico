import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // Base IndexedDB en memoria para probar la capa de datos sin navegador.
    setupFiles: ['fake-indexeddb/auto'],
  },
})
