import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'

/** Resolves absolute URLs for Open Graph tags from VITE_SITE_URL or the Vercel production host. */
function siteUrl(): Plugin {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL
  const base = (process.env.VITE_SITE_URL ?? (vercelHost ? `https://${vercelHost}` : '')).replace(
    /\/$/,
    '',
  )
  return {
    name: 'speccraft-site-url',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', base),
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), siteUrl()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./tests/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    css: false,
  },
})
