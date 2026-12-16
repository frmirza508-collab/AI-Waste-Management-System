import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  // `npm run build:pages` makes the copy for GitHub Pages (fixed address, served from the gh-pages branch at
  // /AI-Waste-Management-System/admin/); it finds the API from server.json, see src/api/client.ts
  base: mode === 'pages' ? '/AI-Waste-Management-System/admin/' : '/',
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
  // `npm run preview` is the public link (scripts/go_public.py): dashboard at /, the API at /api (forwarded to the
  // backend on this PC), the driver web app at /driver/. Built with VITE_API_URL=/api.
  preview: {
    port: 4173,
    host: '127.0.0.1', // the ssh tunnel forwards to 127.0.0.1; "localhost" may listen on ::1 only (tunnel gave 502)
    allowedHosts: ['.trycloudflare.com', '.lhr.life', '.serveo.net', '.serveousercontent.com'],
    // the dashboard and driver web app on GitHub Pages (fixed addresses) call the API through this server
    cors: {
      origin: [/^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/, 'https://frmirza508-collab.github.io'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
}))
