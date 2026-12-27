import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { version } from './package.json'
import { streetStyles } from './build/styles.mjs'
import { withPosterSets } from './src/media/posters.js'

export default defineConfig(({ mode }) => ({
  plugins: [react(), {
    name: 'street-posters',
    transformIndexHtml: withPosterSets
  }],
  css: { postcss: { plugins: [streetStyles()] } },
  define: { 'import.meta.env.GULLYLINGO_VERSION': JSON.stringify(version) },
  base: mode === 'pages' ? './' : '/',
  build: {
    target: 'es2022',
    // A font inside the stylesheet is downloaded by everyone. Each script's sign
    // should only reach the people who see it.
    assetsInlineLimit: file => file.endsWith('.woff2') ? false : undefined,
    rolldownOptions: {
      input: ['index.html', 'first-look/index.html', 'mohan/index.html', 'watch/index.html',
        'watch/pune/index.html', 'watch/order/index.html', 'watch/bill/index.html', 'watch/fare/index.html',
        'watch/turn/index.html', 'watch/aapo/index.html', 'watch/reply/index.html', 'watch/listen/index.html']
    },
    manifest: mode === 'pages' ? 'app-manifest.json' : false,
    sourcemap: false
  }
}))
