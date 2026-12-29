import { defineConfig } from 'vite'

// Relative paths, so the built site also works from a sub-folder such as GitHub Pages
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 900 } })
