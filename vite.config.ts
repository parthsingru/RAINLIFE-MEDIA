import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

/**
 * Share previews (WhatsApp, Instagram, LinkedIn, X) need absolute URLs. Set SITE_URL to the
 * live address when building, e.g. SITE_URL=https://rainlifemedia.com/ npm run build.
 * Without it the tags fall back to relative paths, which work locally but not in previews.
 */
const siteUrl = (): Plugin => ({
  name: 'site-url',
  transformIndexHtml(html) {
    let url = process.env.SITE_URL ?? './'
    if (!url.endsWith('/')) url += '/'
    return html.replaceAll('%SITE_URL%', url)
  },
})

// Relative base so the build also works from a sub-path (e.g. GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), siteUrl()],
  // three.js is code-split into its own lazy chunk (~190 kB gzip); that size is expected
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        // libraries change rarely: separate chunks stay cached across site updates
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return
          if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
          if (/[\\/](gsap|lenis)[\\/]/.test(id)) return 'motion'
        },
      },
    },
  },
})
