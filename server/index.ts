import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { handleApi } from './api.js'

/**
 * Production server: serves the built app from ./dist and the JSON API under
 * /api on a single port. Start it with `npm run build && npm start`.
 */
const PORT = Number(process.env.PORT ?? 3000)
const HOST = process.env.HOST ?? '0.0.0.0'
const DIST_DIR = path.resolve(process.cwd(), 'dist')

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.end()
    return
  }

  const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname)
  let filePath = path.normalize(path.join(DIST_DIR, pathname))
  if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
    res.statusCode = 403
    res.end()
    return
  }

  const info = await stat(filePath).catch(() => null)
  if (!info?.isFile()) {
    // Single-page app: unknown paths fall back to index.html.
    filePath = path.join(DIST_DIR, 'index.html')
  }

  try {
    const body = await readFile(filePath)
    const isAsset = filePath.includes(`${path.sep}assets${path.sep}`)
    res.statusCode = 200
    res.setHeader('Content-Type', CONTENT_TYPES[path.extname(filePath)] ?? 'application/octet-stream')
    res.setHeader(
      'Cache-Control',
      isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    )
    res.end(req.method === 'HEAD' ? undefined : body)
  } catch {
    res.statusCode = 500
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('The app has not been built yet. Run "npm run build" first.')
  }
}

const server = createServer((req, res) => {
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
  const request = pathname.startsWith('/api/') ? handleApi(req, res) : serveStatic(req, res)
  request.catch((error: unknown) => {
    console.error('[server] request failed:', error)
    if (!res.headersSent) res.statusCode = 500
    res.end()
  })
})

server.listen(PORT, HOST, () => {
  console.log(`Task manager running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`)
})
