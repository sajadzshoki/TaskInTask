import { handleRequest } from '../../../server/handler.js'

/** Three-segment API paths: /api/tasks/:id/prompts and /api/tasks/:id/subtasks. */
export default {
  fetch: handleRequest,
}
