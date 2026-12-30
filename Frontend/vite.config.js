import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// The browser talks to one address, also for signing in and for private links. The server answers behind it.
const backend = 'http://127.0.0.1:4080'
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // For the server only, see Backend/src/services/where.js. Browsers are not told about them.
    sourcemap: 'hidden',
    rolldownOptions: {
      output: {
        // React changes far less often than the app. In a file of its own, browsers keep it when a new version comes out.
        codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api/': backend, '/account/': backend },
  },
})
