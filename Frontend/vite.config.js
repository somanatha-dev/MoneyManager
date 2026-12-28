import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// Keep the development browser on one origin, including sign-in and invitation pages.
const backend = 'http://127.0.0.1:4080'
export default defineConfig(({ command, mode, isPreview }) => {
  const connected = command === 'serve' && !isPreview && mode !== 'offline'
  return {
    plugins: [
      react(),
      tailwindcss(),
      connected && {
        name: 'moneymanager-workspace',
        transformIndexHtml(html, ctx) {
          const path = new URL(ctx.originalUrl || ctx.path, 'http://127.0.0.1').pathname
          const workspace = path === '/demo' || path === '/demo/' ? 'demo' : 'personal'
          return html.replace('<html ', '<html data-server="' + workspace + '" ')
        },
      },
    ],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: connected ? { '/api/': backend, '/account/': backend } : undefined,
    },
  }
})
