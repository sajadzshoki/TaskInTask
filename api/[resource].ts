import { handleRequest } from '../server/handler.js'

/**
 * One-segment API paths: /api/state, /api/categories, /api/tasks, /api/import.
 * Routing happens in server/handler.ts. Vercel maps dynamic segments to one
 * segment each, which is why every depth has its own file.
 */
export default {
  fetch: handleRequest,
}
