import { handleRequest } from '../server/handler.js'

/**
 * Single Vercel Function for every /api route (categories, tasks, subtasks,
 * prompts, state, import). Routing happens in server/handler.ts.
 */
export default {
  fetch: handleRequest,
}
