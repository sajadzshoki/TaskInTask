import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Converts a Node request into the Web Request that the API handler expects. */
async function toWebRequest(req: IncomingMessage): Promise<Request> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  const method = req.method ?? 'GET'
  const chunks: Buffer[] = []
  if (method !== 'GET' && method !== 'HEAD') {
    for await (const chunk of req) chunks.push(chunk as Buffer)
  }
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value)
  }
  return new Request(url, {
    method,
    headers,
    body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
  })
}

async function sendWebResponse(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status
  response.headers.forEach((value, key) => res.setHeader(key, value))
  res.end(Buffer.from(await response.arrayBuffer()))
}

/**
 * Serves the API from the same dev server as the app, so `npm run dev` is a
 * single process. The handler is loaded through Vite's module graph, so edits
 * take effect without restarting. This mirrors the Vercel function in api/.
 */
function taskApiPlugin(): Plugin {
  return {
    name: 'task-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const { handleRequest } = await server.ssrLoadModule('/server/handler.ts')
          await sendWebResponse(res, await handleRequest(await toWebRequest(req)))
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

export default defineConfig(({ mode }) => {
  // Make .env.local values visible to the API code running inside Vite.
  // Only server-side prefixes are listed: they must never reach the browser bundle.
  const env = loadEnv(mode, process.cwd(), ['TURSO_', 'APP_', 'SESSION_', 'DEV', 'MARKETING_'])
  // Assign (not ??=) so restarting after .env.local edits actually picks up new values.
  // Otherwise a previous DEV=false sticks in process.env and local SQLite never activates.
  for (const [key, value] of Object.entries(env)) process.env[key] = value

  return {
    plugins: [react(), taskApiPlugin()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      allowedHosts: true,
    },
  }
})
