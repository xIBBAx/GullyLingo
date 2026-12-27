import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'pages' ? './' : '/',
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: ['index.html', 'mohan/index.html', 'watch/index.html',
        'watch/pune/index.html', 'watch/order/index.html', 'watch/bill/index.html', 'watch/fare/index.html']
    },
    manifest: mode === 'pages' ? 'app-manifest.json' : false,
    sourcemap: false
  }
}))
