import {
  MAX_CATEGORY_NAME_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_PROMPT_LENGTH,
  MAX_PROMPT_TITLE_LENGTH,
  MAX_SUBTASK_TITLE_LENGTH,
  MAX_TITLE_LENGTH,
  PRIORITIES,
  TASK_STATUSES,
  type Priority,
  type TaskFilters,
  type TaskStatus,
} from '../shared/model.js'
import {
  createCategory,
  createSubtask,
  createTask,
  deleteCategory,
  deleteSubtask,
  deleteTask,
  exportData,
  getWorkspaceState,
  importData,
  listTasks,
  reorderCategories,
  updateCategory,
  updateSubtask,
  updateTask,
  type CategoryPatch,
  createPrompt,
  deletePrompt,
  updatePrompt,
  type ImportPayload,
  type PromptInput,
  type PromptPatch,
  type SubtaskPatch,
  type TaskPatch,
} from './repository.js'
import { ApiError } from './errors.js'
import {
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  getAuthConfig,
  isValidSessionToken,
  passwordMatches,
  readSessionCookie,
  sessionCookie,
} from './session.js'

const MAX_BODY_BYTES = 5 * 1024 * 1024
const ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

type Body = Record<string, unknown>

interface RouteResult {
  status: number
  data?: unknown
}

// ----- Validation helpers -----

function invalid(code: string): ApiError {
  return new ApiError(400, code)
}

function asObject(value: unknown, code = 'invalid_body'): Body {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw invalid(code)
  return value as Body
}

function text(
  value: unknown,
  code: string,
  max: number,
  options: { trim?: boolean; allowEmpty?: boolean } = {},
): string {
  const { trim = true, allowEmpty = false } = options
  if (typeof value !== 'string') throw invalid(code)
  const result = trim ? value.trim() : value
  if (!allowEmpty && result === '') throw invalid(code)
  if (result.length > max) throw invalid(code)
  return result
}

function oneOf<T extends string>(value: unknown, options: readonly T[], code: string): T {
  if (typeof value !== 'string' || !(options as readonly string[]).includes(value)) throw invalid(code)
  return value as T
}

function nullableId(value: unknown, code: string): string | null {
  if (value === null) return null
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) throw invalid(code)
  return value
}

function id(value: unknown, code: string): string {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) throw invalid(code)
  return value
}

function hexColor(value: unknown): string {
  if (typeof value !== 'string' || !HEX_COLOR.test(value)) throw invalid('invalid_color')
  return value
}

function isoDate(value: unknown): string {
  if (typeof value !== 'string' || value.length > 40 || Number.isNaN(Date.parse(value))) {
    throw invalid('invalid_date')
  }
  return value
}

/** Reads an optional field: returns undefined when the key is absent. */
function field<T>(body: Body, key: string, parse: (value: unknown) => T): T | undefined {
  return key in body ? parse(body[key]) : undefined
}

// ----- Field parsers -----

const parseTitle = (value: unknown) => text(value, 'invalid_title', MAX_TITLE_LENGTH)
const parseDescription = (value: unknown) =>
  text(value, 'invalid_description', MAX_DESCRIPTION_LENGTH, { allowEmpty: true })
const parsePromptTitle = (value: unknown) =>
  text(value, 'invalid_title', MAX_PROMPT_TITLE_LENGTH, { allowEmpty: true })
/** Content must contain something; the stored text keeps its original whitespace. */
const parsePromptContent = (value: unknown) => {
  const content = text(value, 'invalid_content', MAX_PROMPT_LENGTH, { trim: false })
  if (content.trim() === '') throw invalid('invalid_content')
  return content
}
const parseExecuted = (value: unknown): boolean => {
  if (typeof value !== 'boolean') throw invalid('invalid_executed')
  return value
}
const parsePriority = (value: unknown): Priority => oneOf(value, PRIORITIES, 'invalid_priority')
const parseStatus = (value: unknown): TaskStatus => oneOf(value, TASK_STATUSES, 'invalid_status')
const parseCategoryId = (value: unknown) => nullableId(value, 'invalid_category')
const parseFavorite = (value: unknown): boolean => {
  if (typeof value !== 'boolean') throw invalid('invalid_favorite')
  return value
}
/** Stores the instant in canonical UTC form, so the client's time zone never reaches the database. */
const parseScheduledAt = (value: unknown): string => {
  if (typeof value !== 'string' || value.length > 40) throw invalid('invalid_scheduled_at')
  const time = Date.parse(value)
  if (Number.isNaN(time)) throw invalid('invalid_scheduled_at')
  return new Date(time).toISOString()
}
const parseCategoryName = (value: unknown) =>
  text(value, 'invalid_name', MAX_CATEGORY_NAME_LENGTH)
const parseSubtaskTitle = (value: unknown) =>
  text(value, 'invalid_title', MAX_SUBTASK_TITLE_LENGTH)
const MAX_SEARCH_LENGTH = 200
const MAX_ORDER_LENGTH = 500

/** Reads the task list query string. Every parameter is optional. */
function parseListQuery(query: URLSearchParams): { page: number; filters: TaskFilters } {
  const rawPage = query.get('page') ?? '1'
  if (!/^[1-9]\d{0,5}$/.test(rawPage)) throw invalid('invalid_page')

  const rawCategory = query.get('category')
  const rawStatus = query.get('status')
  const rawFrom = query.get('from')
  const rawBefore = query.get('before')
  const rawSearch = query.get('q')

  return {
    page: Number(rawPage),
    filters: {
      categoryId: rawCategory === null || rawCategory === 'all' ? null : id(rawCategory, 'invalid_category'),
      status: rawStatus === null || rawStatus === '' ? null : oneOf(rawStatus, TASK_STATUSES, 'invalid_status'),
      from: rawFrom === null || rawFrom === '' ? '' : parseScheduledAt(rawFrom),
      before: rawBefore === null || rawBefore === '' ? '' : parseScheduledAt(rawBefore),
      query: rawSearch === null ? '' : text(rawSearch, 'invalid_query', MAX_SEARCH_LENGTH, { allowEmpty: true }),
    },
  }
}

/** Export scope: a category id, or everything when omitted or "all". */
function parseExportCategory(query: URLSearchParams): string | null {
  const raw = query.get('category')
  if (raw === null || raw === '' || raw === 'all') return null
  return id(raw, 'invalid_category')
}

/** The new order of categories: a list of distinct category ids. */
function parseCategoryOrder(body: Body): string[] {
  if (!Array.isArray(body.ids) || body.ids.length > MAX_ORDER_LENGTH) throw invalid('invalid_order')
  const ids = body.ids.map((value) => id(value, 'invalid_order'))
  if (new Set(ids).size !== ids.length) throw invalid('invalid_order')
  return ids
}

function parseCategoryCreate(body: Body) {
  return { name: parseCategoryName(body.name), color: hexColor(body.color) }
}

function parseCategoryPatch(body: Body): CategoryPatch {
  return {
    name: field(body, 'name', parseCategoryName),
    color: field(body, 'color', hexColor),
  }
}

function parsePromptCreate(body: Body): PromptInput {
  return {
    title: field(body, 'title', parsePromptTitle) ?? '',
    content: parsePromptContent(body.content),
  }
}

function parsePromptPatch(body: Body): PromptPatch {
  return {
    title: field(body, 'title', parsePromptTitle),
    content: field(body, 'content', parsePromptContent),
    executed: field(body, 'executed', parseExecuted),
  }
}

function parseTaskCreate(body: Body) {
  return {
    title: parseTitle(body.title),
    description: field(body, 'description', parseDescription) ?? '',
    priority: field(body, 'priority', parsePriority) ?? 'medium',
    status: field(body, 'status', parseStatus) ?? 'not_started',
    categoryId: field(body, 'categoryId', parseCategoryId) ?? null,
    // Without a date, a new task is for the moment it is created.
    scheduledAt: field(body, 'scheduledAt', parseScheduledAt) ?? new Date().toISOString(),
  }
}

function parseTaskPatch(body: Body): TaskPatch {
  return {
    title: field(body, 'title', parseTitle),
    description: field(body, 'description', parseDescription),
    priority: field(body, 'priority', parsePriority),
    status: field(body, 'status', parseStatus),
    categoryId: field(body, 'categoryId', parseCategoryId),
    scheduledAt: field(body, 'scheduledAt', parseScheduledAt),
    favorite: field(body, 'favorite', parseFavorite),
  }
}

function parseSubtaskPatch(body: Body): SubtaskPatch {
  const patch: SubtaskPatch = {
    title: field(body, 'title', parseSubtaskTitle),
  }
  if ('completed' in body) {
    if (typeof body.completed !== 'boolean') throw invalid('invalid_completed')
    patch.completed = body.completed
  }
  return patch
}

function parseImport(body: Body): ImportPayload {
  const rawCategories = Array.isArray(body.categories) ? body.categories : []
  const rawTasks = Array.isArray(body.tasks) ? body.tasks : []

  const categories = rawCategories.map((raw) => {
    const category = asObject(raw)
    return {
      id: id(category.id, 'invalid_id'),
      name: parseCategoryName(category.name),
      color: hexColor(category.color),
      createdAt: isoDate(category.createdAt),
      updatedAt: isoDate(category.updatedAt),
    }
  })

  const tasks = rawTasks.map((raw) => {
    const task = asObject(raw)
    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : []
    const prompts = Array.isArray(task.prompts) ? task.prompts : []
    return {
      id: id(task.id, 'invalid_id'),
      title: parseTitle(task.title),
      description: parseDescription(task.description ?? ''),
      priority: parsePriority(task.priority),
      status: parseStatus(task.status),
      categoryId: task.categoryId === undefined ? null : parseCategoryId(task.categoryId),
      // Exports from before this field existed: the creation time is the best known date.
      // Both go through parseScheduledAt so the stored value is always canonical UTC; the date filter relies on that.
      scheduledAt:
        task.scheduledAt === undefined ? parseScheduledAt(task.createdAt) : parseScheduledAt(task.scheduledAt),
      // Exports from before this field existed: not starred.
      favorite: task.favorite === true,
      createdAt: isoDate(task.createdAt),
      updatedAt: isoDate(task.updatedAt),
      subtasks: subtasks.map((rawSubtask) => {
        const subtask = asObject(rawSubtask)
        if (typeof subtask.completed !== 'boolean') throw invalid('invalid_completed')
        return {
          id: id(subtask.id, 'invalid_id'),
          title: parseSubtaskTitle(subtask.title),
          completed: subtask.completed,
        }
      }),
      prompts: prompts.map((rawPrompt) => {
        const prompt = asObject(rawPrompt)
        return {
          id: id(prompt.id, 'invalid_id'),
          title: parsePromptTitle(prompt.title ?? ''),
          content: parsePromptContent(prompt.content),
          // Older exports have no flag; treat those prompts as not run yet.
          executed: prompt.executed === true,
          createdAt: isoDate(prompt.createdAt),
          updatedAt: isoDate(prompt.updatedAt),
        }
      }),
    }
  })

  return { categories, tasks }
}

// ----- Routing -----

function ok(data: unknown): RouteResult {
  return { status: 200, data }
}

function created(data: unknown): RouteResult {
  return { status: 201, data }
}

const noContent: RouteResult = { status: 204 }

async function route(
  method: string,
  parts: string[],
  body: Body,
  query: URLSearchParams,
): Promise<RouteResult> {
  const [resource, resourceId, child] = parts

  if (method === 'GET' && resource === 'state' && parts.length === 1) {
    return ok(await getWorkspaceState())
  }

  if (method === 'GET' && resource === 'tasks' && parts.length === 1) {
    const { page, filters } = parseListQuery(query)
    return ok(await listTasks(filters, page))
  }

  if (method === 'GET' && resource === 'export' && parts.length === 1) {
    return ok(await exportData(parseExportCategory(query)))
  }

  if (resource === 'categories' && parts.length === 1 && method === 'POST') {
    return created(await createCategory(parseCategoryCreate(body)))
  }
  if (resource === 'categories' && resourceId === 'reorder' && parts.length === 2 && method === 'POST') {
    return ok(await reorderCategories(parseCategoryOrder(body)))
  }
  if (resource === 'categories' && parts.length === 2) {
    const categoryId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(await updateCategory(categoryId, parseCategoryPatch(body)))
    if (method === 'DELETE') {
      await deleteCategory(categoryId)
      return noContent
    }
  }

  if (resource === 'tasks' && parts.length === 1 && method === 'POST') {
    return created(await createTask(parseTaskCreate(body)))
  }
  if (resource === 'tasks' && parts.length === 2) {
    const taskId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(await updateTask(taskId, parseTaskPatch(body)))
    if (method === 'DELETE') {
      await deleteTask(taskId)
      return noContent
    }
  }
  if (resource === 'tasks' && parts.length === 3 && child === 'subtasks' && method === 'POST') {
    const taskId = id(resourceId, 'invalid_id')
    return created(await createSubtask(taskId, parseSubtaskTitle(body.title)))
  }
  if (resource === 'tasks' && parts.length === 3 && child === 'prompts' && method === 'POST') {
    const taskId = id(resourceId, 'invalid_id')
    return created(await createPrompt(taskId, parsePromptCreate(body)))
  }

  if (resource === 'prompts' && parts.length === 2) {
    const promptId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(await updatePrompt(promptId, parsePromptPatch(body)))
    if (method === 'DELETE') return ok(await deletePrompt(promptId))
  }

  if (resource === 'subtasks' && parts.length === 2) {
    const subtaskId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(await updateSubtask(subtaskId, parseSubtaskPatch(body)))
    if (method === 'DELETE') return ok(await deleteSubtask(subtaskId))
  }

  if (resource === 'import' && parts.length === 1 && method === 'POST') {
    await importData(parseImport(body))
    return ok({ ok: true })
  }

  throw new ApiError(404, 'not_found')
}

// ----- HTTP plumbing -----

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
}

function jsonResponse(status: number, data?: unknown, extraHeaders: Record<string, string> = {}): Response {
  if (status === 204 || data === undefined) return new Response(null, { status, headers: extraHeaders })
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extraHeaders } })
}

/** Reads the JSON body. An empty body counts as {}. Malformed JSON is rejected. */
async function readJsonBody(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get('content-length') ?? 0)
  if (declared > MAX_BODY_BYTES) throw new ApiError(413, 'payload_too_large')

  const text = await request.text()
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) throw new ApiError(413, 'payload_too_large')
  if (text === '') return {}
  try {
    return JSON.parse(text)
  } catch {
    throw invalid('invalid_json')
  }
}

/** Path segments below /api, e.g. "/api/tasks/abc/prompts" -> ["tasks", "abc", "prompts"]. */
function apiSegments(request: Request): string[] {
  const segments = new URL(request.url).pathname.split('/').filter(Boolean)
  if (segments[0] === 'api') segments.shift()
  return segments
}

// ----- Session (simple shared password) -----

/**
 * /api/auth/session, /api/auth/login and /api/auth/logout. These are the only
 * routes that work without a session. The password is checked here, on the
 * server, and never leaves it.
 */
async function handleAuth(request: Request, segments: string[]): Promise<Response> {
  const action = segments[1]
  if (segments.length !== 2) throw new ApiError(404, 'not_found')

  if (action === 'session' && request.method === 'GET') {
    const config = getAuthConfig()
    const token = readSessionCookie(request.headers.get('cookie'))
    return jsonResponse(200, { authenticated: isValidSessionToken(config, token) })
  }

  if (action === 'login' && request.method === 'POST') {
    const config = getAuthConfig()
    const body = asObject(await readJsonBody(request))
    const candidate = typeof body.password === 'string' ? body.password : ''
    if (candidate === '' || !passwordMatches(config, candidate)) {
      throw new ApiError(401, 'invalid_password')
    }
    return jsonResponse(
      200,
      { ok: true },
      { 'Set-Cookie': sessionCookie(createSessionToken(config), SESSION_MAX_AGE_SECONDS) },
    )
  }

  if (action === 'logout' && request.method === 'POST') {
    // The token stays valid until it expires. Clearing the cookie is what logs this browser out.
    return jsonResponse(204, undefined, { 'Set-Cookie': sessionCookie('', 0) })
  }

  throw new ApiError(404, 'not_found')
}

/** Rejects the request unless it carries a valid session cookie. */
function requireSession(request: Request): void {
  const config = getAuthConfig()
  if (!isValidSessionToken(config, readSessionCookie(request.headers.get('cookie')))) {
    throw new ApiError(401, 'unauthorized')
  }
}

/** Handles every request under /api. Responses are always JSON. */
export async function handleRequest(request: Request): Promise<Response> {
  try {
    const segments = apiSegments(request)
    if (segments[0] === 'auth') return await handleAuth(request, segments)

    // Check the session before reading the body or touching the database.
    requireSession(request)

    const method = request.method
    const body =
      method === 'POST' || method === 'PATCH' ? asObject(await readJsonBody(request)) : {}
    const result = await route(method, segments, body, new URL(request.url).searchParams)
    return jsonResponse(result.status, result.data)
  } catch (error) {
    if (error instanceof ApiError) {
      return jsonResponse(error.status, { error: error.code })
    }
    console.error('[api] unexpected error:', error)
    return jsonResponse(500, { error: 'server_error' })
  }
}
