import type { IncomingMessage, ServerResponse } from 'node:http'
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
  type TaskStatus,
} from '../shared/model.js'
import {
  createCategory,
  createSubtask,
  createTask,
  deleteCategory,
  deleteSubtask,
  deleteTask,
  getState,
  importData,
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
const parsePriority = (value: unknown): Priority => oneOf(value, PRIORITIES, 'invalid_priority')
const parseStatus = (value: unknown): TaskStatus => oneOf(value, TASK_STATUSES, 'invalid_status')
const parseCategoryId = (value: unknown) => nullableId(value, 'invalid_category')
const parseCategoryName = (value: unknown) =>
  text(value, 'invalid_name', MAX_CATEGORY_NAME_LENGTH)
const parseSubtaskTitle = (value: unknown) =>
  text(value, 'invalid_title', MAX_SUBTASK_TITLE_LENGTH)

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
  }
}

function parseTaskCreate(body: Body) {
  return {
    title: parseTitle(body.title),
    description: field(body, 'description', parseDescription) ?? '',
    priority: field(body, 'priority', parsePriority) ?? 'medium',
    status: field(body, 'status', parseStatus) ?? 'not_started',
    categoryId: field(body, 'categoryId', parseCategoryId) ?? null,
  }
}

function parseTaskPatch(body: Body): TaskPatch {
  return {
    title: field(body, 'title', parseTitle),
    description: field(body, 'description', parseDescription),
    priority: field(body, 'priority', parsePriority),
    status: field(body, 'status', parseStatus),
    categoryId: field(body, 'categoryId', parseCategoryId),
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

function route(method: string, parts: string[], body: Body): RouteResult {
  const [resource, resourceId, child] = parts

  if (method === 'GET' && resource === 'state' && parts.length === 1) {
    return ok(getState())
  }

  if (resource === 'categories' && parts.length === 1 && method === 'POST') {
    return created(createCategory(parseCategoryCreate(body)))
  }
  if (resource === 'categories' && parts.length === 2) {
    const categoryId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(updateCategory(categoryId, parseCategoryPatch(body)))
    if (method === 'DELETE') {
      deleteCategory(categoryId)
      return noContent
    }
  }

  if (resource === 'tasks' && parts.length === 1 && method === 'POST') {
    return created(createTask(parseTaskCreate(body)))
  }
  if (resource === 'tasks' && parts.length === 2) {
    const taskId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(updateTask(taskId, parseTaskPatch(body)))
    if (method === 'DELETE') {
      deleteTask(taskId)
      return noContent
    }
  }
  if (resource === 'tasks' && parts.length === 3 && child === 'subtasks' && method === 'POST') {
    const taskId = id(resourceId, 'invalid_id')
    return created(createSubtask(taskId, parseSubtaskTitle(body.title)))
  }

  if (resource === 'tasks' && parts.length === 3 && child === 'prompts' && method === 'POST') {
    const taskId = id(resourceId, 'invalid_id')
    return created(createPrompt(taskId, parsePromptCreate(body)))
  }

  if (resource === 'prompts' && parts.length === 2) {
    const promptId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(updatePrompt(promptId, parsePromptPatch(body)))
    if (method === 'DELETE') return ok(deletePrompt(promptId))
  }

  if (resource === 'subtasks' && parts.length === 2) {
    const subtaskId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(updateSubtask(subtaskId, parseSubtaskPatch(body)))
    if (method === 'DELETE') return ok(deleteSubtask(subtaskId))
  }

  if (resource === 'import' && parts.length === 1 && method === 'POST') {
    importData(parseImport(body))
    return ok({ ok: true })
  }

  throw new ApiError(404, 'not_found')
}

// ----- HTTP plumbing -----

function sendJson(res: ServerResponse, status: number, data?: unknown): void {
  if (status === 204 || data === undefined) {
    res.statusCode = status
    res.end()
    return
  }
  const payload = JSON.stringify(data)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(payload)
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = chunk as Buffer
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new ApiError(413, 'payload_too_large')
    chunks.push(buffer)
  }
  if (size === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw invalid('invalid_json')
  }
}

/** Handles every request under /api. Responses are always JSON. */
export async function handleApi(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const method = req.method ?? 'GET'
    const url = new URL(req.url ?? '/', 'http://localhost')
    const parts = url.pathname.split('/').filter(Boolean).slice(1) // drop "api"
    const body =
      method === 'POST' || method === 'PATCH' ? asObject(await readJsonBody(req)) : {}
    const result = route(method, parts, body)
    sendJson(res, result.status, result.data)
  } catch (error) {
    if (error instanceof ApiError) {
      sendJson(res, error.status, { error: error.code })
    } else {
      console.error('[api] unexpected error:', error)
      sendJson(res, 500, { error: 'server_error' })
    }
  }
}
