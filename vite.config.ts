import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Relative base so the build also works from a sub-path (e.g. GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // three.js is code-split into its own lazy chunk (~190 kB gzip); that size is expected
  build: { chunkSizeWarningLimit: 800 },
})
