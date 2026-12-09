import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  // Rutas relativas: la app se puede servir desde cualquier carpeta (por ejemplo, GitHub Pages).
  base: './',
  test: {
    include: ['tests/**/*.test.ts'],
    // Base IndexedDB en memoria para probar la capa de datos sin navegador.
    setupFiles: ['fake-indexeddb/auto'],
  },
})
