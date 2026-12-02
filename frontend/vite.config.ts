import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

/** Files from public/ that the app needs offline (army data is cached as it's used). */
const PUBLIC_SHELL = ['manifest.webmanifest', 'favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'army-data/metadata.json']

/**
 * Writes sw.js at build time from src/sw-template.js, with this build's version and the list of
 * built files to keep offline. A new version makes installed copies update on their next load.
 */
function serviceWorker(): Plugin {
  return {
    name: 'infinity-command-sw',
    apply: 'build',
    async generateBundle(_, bundle) {
      const { readFile } = await import('node:fs/promises')
      const template = await readFile(new URL('./src/sw-template.js', import.meta.url), 'utf8')
      const files = ['./', ...Object.keys(bundle).filter(f => !f.endsWith('.map')), ...PUBLIC_SHELL]
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace('__VERSION__', new Date().toISOString())
          .replace('__FILES__', JSON.stringify(files)),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the app from /<repo>/; the deploy workflow sets BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), serviceWorker()],
})
