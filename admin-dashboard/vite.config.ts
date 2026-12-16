import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
  // `npm run preview` is the public link (scripts/go_public.py): dashboard at /, the API at /api (forwarded to the
  // backend on this PC), the driver web app at /driver/. Built with VITE_API_URL=/api.
  preview: {
    port: 4173,
    allowedHosts: ['.trycloudflare.com', '.lhr.life', '.serveo.net', '.serveousercontent.com'],
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
