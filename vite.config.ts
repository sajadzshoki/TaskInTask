import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Serves the JSON API from the same dev server as the app, so `npm run dev`
 * is a single process. The API source is loaded through Vite's module graph,
 * so server edits take effect without restarting.
 */
function taskApiPlugin(): Plugin {
  return {
    name: 'task-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const api = await server.ssrLoadModule('/server/api.ts')
          await api.handleApi(req, res)
        } catch (error) {
          server.config.logger.error(`[api] ${String(error)}`)
          if (!res.headersSent) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
          }
          res.end(JSON.stringify({ error: 'server_error' }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), taskApiPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
})
