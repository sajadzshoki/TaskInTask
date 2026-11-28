import { handleRequest } from '../../server/handler.js'

/** Two-segment API paths: /api/categories/:id, /api/tasks/:id, /api/prompts/:id, /api/subtasks/:id. */
export default {
  fetch: handleRequest,
}
