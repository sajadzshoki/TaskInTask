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
  DEFAULT_MARKETING_PURPOSE,
  MARKETING_CHANNELS,
  MARKETING_PURPOSES,
  MARKETING_RECEPTIONS,
  MAX_MARKETING_APP_NAME_LENGTH,
  MAX_MARKETING_BUSINESS_NAME_LENGTH,
  MAX_MARKETING_INSTAGRAM_LENGTH,
  MAX_MARKETING_NAME_LENGTH,
  MAX_MARKETING_NOTES_LENGTH,
  MAX_MARKETING_PHONE_LENGTH,
  type MarketingChannel,
  type MarketingContactFilters,
  type MarketingPurpose,
  type MarketingReception,
} from '../shared/marketing.js'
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
import {
  createMarketingApp,
  createMarketingContact,
  deleteMarketingApp,
  deleteMarketingContact,
  exportMarketingData,
  getMarketingWorkspaceState,
  listMarketingContacts,
  updateMarketingApp,
  updateMarketingContact,
  type MarketingAppPatch,
  type MarketingContactInput,
  type MarketingContactPatch,
} from './marketingRepository.js'
import {
  MAX_PROJECT_AGENT_LENGTH,
  MAX_PROJECT_AGENTS,
  MAX_PROJECT_CATEGORIES,
  MAX_PROJECT_COVER_LENGTH,
  MAX_PROJECT_DESCRIPTION_LENGTH,
  MAX_PROJECT_LINKS,
  MAX_PROJECT_LINK_TITLE_LENGTH,
  MAX_PROJECT_LINK_URL_LENGTH,
  MAX_PROJECT_NAME_LENGTH,
  MAX_PROJECT_SHORT_TEXT_LENGTH,
  MAX_PROJECT_TEXT_LENGTH,
  MAX_PROJECT_CHOICE_REASON_LENGTH,
  PROJECT_STATUSES,
  type ProjectDraft,
  type ProjectLinkDraft,
  type ProjectStatus,
} from '../shared/projects.js'
import {
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENT_MIME_LENGTH,
  MAX_DOCUMENT_NAME_LENGTH,
  MAX_DOCUMENT_TITLE_LENGTH,
} from '../shared/documents.js'
import {
  clearProjectChoice,
  createProject,
  deleteProject,
  exportProjects,
  getProject,
  listProjectChoices,
  listProjects,
  setProjectChoice,
  updateProject,
  type ProjectPatch,
} from './projectRepository.js'
import {
  createDocument,
  deleteDocument,
  getDocument,
  getDocumentContent,
  listDocuments,
  renameDocument,
} from './documentRepository.js'
import { exportAccountBackup } from './backupRepository.js'
import { ApiError } from './errors.js'
import {
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  getSessionSecret,
  readSessionCookie,
  readSessionUser,
  requestIsHttps,
  sessionCookie,
} from './session.js'
import {
  authenticateUser,
  createAndStoreOtp,
  createUser,
  findUserById,
  requireNormalizedPhone,
  requirePassword,
  requireUserName,
  resetPasswordWithOtp,
  type UserRecord,
} from './userRepository.js'
import { sendOtpSms } from './kavenegar.js'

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
  userId: string,
  method: string,
  parts: string[],
  body: Body,
  query: URLSearchParams,
): Promise<RouteResult> {
  const [resource, resourceId, child] = parts

  if (method === 'GET' && resource === 'state' && parts.length === 1) {
    return ok(await getWorkspaceState(userId))
  }

  if (method === 'GET' && resource === 'tasks' && parts.length === 1) {
    const { page, filters } = parseListQuery(query)
    return ok(await listTasks(userId, filters, page))
  }

  if (method === 'GET' && resource === 'export' && parts.length === 1) {
    return ok(await exportData(userId, parseExportCategory(query)))
  }

  if (resource === 'categories' && parts.length === 1 && method === 'POST') {
    return created(await createCategory(userId, parseCategoryCreate(body)))
  }
  if (resource === 'categories' && resourceId === 'reorder' && parts.length === 2 && method === 'POST') {
    return ok(await reorderCategories(userId, parseCategoryOrder(body)))
  }
  if (resource === 'categories' && parts.length === 2) {
    const categoryId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(await updateCategory(userId, categoryId, parseCategoryPatch(body)))
    if (method === 'DELETE') {
      await deleteCategory(userId, categoryId)
      return noContent
    }
  }

  if (resource === 'tasks' && parts.length === 1 && method === 'POST') {
    return created(await createTask(userId, parseTaskCreate(body)))
  }
  if (resource === 'tasks' && parts.length === 2) {
    const taskId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(await updateTask(userId, taskId, parseTaskPatch(body)))
    if (method === 'DELETE') {
      await deleteTask(userId, taskId)
      return noContent
    }
  }
  if (resource === 'tasks' && parts.length === 3 && child === 'subtasks' && method === 'POST') {
    const taskId = id(resourceId, 'invalid_id')
    return created(await createSubtask(userId, taskId, parseSubtaskTitle(body.title)))
  }
  if (resource === 'tasks' && parts.length === 3 && child === 'prompts' && method === 'POST') {
    const taskId = id(resourceId, 'invalid_id')
    return created(await createPrompt(userId, taskId, parsePromptCreate(body)))
  }

  if (resource === 'prompts' && parts.length === 2) {
    const promptId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(await updatePrompt(userId, promptId, parsePromptPatch(body)))
    if (method === 'DELETE') return ok(await deletePrompt(userId, promptId))
  }

  if (resource === 'subtasks' && parts.length === 2) {
    const subtaskId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(await updateSubtask(userId, subtaskId, parseSubtaskPatch(body)))
    if (method === 'DELETE') return ok(await deleteSubtask(userId, subtaskId))
  }

  if (resource === 'import' && parts.length === 1 && method === 'POST') {
    await importData(userId, parseImport(body))
    return ok({ ok: true })
  }

  throw new ApiError(404, 'not_found')
}

const parseMarketingAppName = (value: unknown) =>
  text(value, 'invalid_name', MAX_MARKETING_APP_NAME_LENGTH)
const parseMarketingPurpose = (value: unknown): MarketingPurpose =>
  oneOf(value, MARKETING_PURPOSES, 'invalid_purpose')
const parseMarketingReception = (value: unknown): MarketingReception | '' => {
  if (value === '' || value === null) return ''
  return oneOf(value, MARKETING_RECEPTIONS, 'invalid_reception')
}
const parseOptionalText = (value: unknown, code: string, max: number) =>
  text(value, code, max, { allowEmpty: true })

function parseIdList(value: unknown, code: string): string[] {
  if (!Array.isArray(value) || value.length > 100) throw invalid(code)
  const ids = value.map((item) => id(item, code))
  if (new Set(ids).size !== ids.length) throw invalid(code)
  return ids
}

function parseChannelList(value: unknown): MarketingChannel[] {
  if (!Array.isArray(value) || value.length > MARKETING_CHANNELS.length) {
    throw invalid('invalid_channels')
  }
  const channels = value.map((item) => oneOf(item, MARKETING_CHANNELS, 'invalid_channels'))
  if (new Set(channels).size !== channels.length) throw invalid('invalid_channels')
  return channels
}

function parseMarketingContactCreate(body: Body): MarketingContactInput {
  return {
    purpose: field(body, 'purpose', parseMarketingPurpose) ?? DEFAULT_MARKETING_PURPOSE,
    phone: field(body, 'phone', (v) => parseOptionalText(v, 'invalid_phone', MAX_MARKETING_PHONE_LENGTH)) ?? '',
    name: field(body, 'name', (v) => parseOptionalText(v, 'invalid_name', MAX_MARKETING_NAME_LENGTH)) ?? '',
    businessName:
      field(body, 'businessName', (v) =>
        parseOptionalText(v, 'invalid_business_name', MAX_MARKETING_BUSINESS_NAME_LENGTH),
      ) ?? '',
    instagram:
      field(body, 'instagram', (v) =>
        parseOptionalText(v, 'invalid_instagram', MAX_MARKETING_INSTAGRAM_LENGTH),
      ) ?? '',
    notes:
      field(body, 'notes', (v) => parseOptionalText(v, 'invalid_notes', MAX_MARKETING_NOTES_LENGTH)) ?? '',
    reception: field(body, 'reception', parseMarketingReception) ?? '',
    appIds: field(body, 'appIds', (v) => parseIdList(v, 'invalid_apps')) ?? [],
    channels: field(body, 'channels', parseChannelList) ?? [],
  }
}

function parseMarketingContactPatch(body: Body): MarketingContactPatch {
  return {
    purpose: field(body, 'purpose', parseMarketingPurpose),
    phone: field(body, 'phone', (v) => parseOptionalText(v, 'invalid_phone', MAX_MARKETING_PHONE_LENGTH)),
    name: field(body, 'name', (v) => parseOptionalText(v, 'invalid_name', MAX_MARKETING_NAME_LENGTH)),
    businessName: field(body, 'businessName', (v) =>
      parseOptionalText(v, 'invalid_business_name', MAX_MARKETING_BUSINESS_NAME_LENGTH),
    ),
    instagram: field(body, 'instagram', (v) =>
      parseOptionalText(v, 'invalid_instagram', MAX_MARKETING_INSTAGRAM_LENGTH),
    ),
    notes: field(body, 'notes', (v) => parseOptionalText(v, 'invalid_notes', MAX_MARKETING_NOTES_LENGTH)),
    reception: field(body, 'reception', parseMarketingReception),
    appIds: field(body, 'appIds', (v) => parseIdList(v, 'invalid_apps')),
    channels: field(body, 'channels', parseChannelList),
  }
}

function parseMarketingAppPatch(body: Body): MarketingAppPatch {
  return { name: field(body, 'name', parseMarketingAppName) }
}

function parseMarketingListQuery(query: URLSearchParams): {
  page: number
  filters: MarketingContactFilters
} {
  const rawPage = query.get('page') ?? '1'
  if (!/^[1-9]\d{0,5}$/.test(rawPage)) throw invalid('invalid_page')

  const rawPurpose = query.get('purpose')
  const rawReception = query.get('reception')
  const rawApp = query.get('app')
  const rawChannel = query.get('channel')
  const rawSearch = query.get('q')

  return {
    page: Number(rawPage),
    filters: {
      purpose:
        rawPurpose === null || rawPurpose === ''
          ? null
          : oneOf(rawPurpose, MARKETING_PURPOSES, 'invalid_purpose'),
      reception:
        rawReception === null || rawReception === ''
          ? null
          : oneOf(rawReception, MARKETING_RECEPTIONS, 'invalid_reception'),
      appId: rawApp === null || rawApp === '' || rawApp === 'all' ? null : id(rawApp, 'invalid_app'),
      channel:
        rawChannel === null || rawChannel === ''
          ? null
          : oneOf(rawChannel, MARKETING_CHANNELS, 'invalid_channel'),
      query:
        rawSearch === null ? '' : text(rawSearch, 'invalid_query', MAX_SEARCH_LENGTH, { allowEmpty: true }),
    },
  }
}

async function routeMarketing(
  userId: string,
  method: string,
  parts: string[],
  body: Body,
  query: URLSearchParams,
): Promise<RouteResult> {
  // parts: ['marketing', resource, resourceId?]
  const [, resource, resourceId] = parts

  if (method === 'GET' && resource === 'state' && parts.length === 2) {
    return ok(await getMarketingWorkspaceState(userId))
  }

  if (method === 'GET' && resource === 'export' && parts.length === 2) {
    return ok(await exportMarketingData(userId))
  }

  if (method === 'GET' && resource === 'contacts' && parts.length === 2) {
    const { page, filters } = parseMarketingListQuery(query)
    return ok(await listMarketingContacts(userId, filters, page))
  }

  if (resource === 'contacts' && parts.length === 2 && method === 'POST') {
    return created(await createMarketingContact(userId, parseMarketingContactCreate(body)))
  }

  if (resource === 'contacts' && parts.length === 3) {
    const contactId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') {
      return ok(await updateMarketingContact(userId, contactId, parseMarketingContactPatch(body)))
    }
    if (method === 'DELETE') {
      await deleteMarketingContact(userId, contactId)
      return noContent
    }
  }

  if (resource === 'apps' && parts.length === 2 && method === 'POST') {
    return created(await createMarketingApp(userId, { name: parseMarketingAppName(body.name) }))
  }

  if (resource === 'apps' && parts.length === 3) {
    const appId = id(resourceId, 'invalid_id')
    if (method === 'PATCH') return ok(await updateMarketingApp(userId, appId, parseMarketingAppPatch(body)))
    if (method === 'DELETE') {
      await deleteMarketingApp(userId, appId)
      return noContent
    }
  }

  throw new ApiError(404, 'not_found')
}

// ----- Projects -----

const parseProjectStatus = (value: unknown): ProjectStatus =>
  oneOf(value, PROJECT_STATUSES, 'invalid_status')

const projectText = (value: unknown, code: string, max: number) =>
  text(value, code, max, { allowEmpty: true })

function parseProjectDay(value: unknown): string {
  if (value === null || value === '') return ''
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw invalid('invalid_date')
  }
  return value
}

function parseProjectAgents(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_PROJECT_AGENTS) throw invalid('invalid_agents')
  const agents = value.map((item) => text(item, 'invalid_agents', MAX_PROJECT_AGENT_LENGTH))
  const seen = new Set<string>()
  return agents.filter((agent) => {
    const key = agent.toLocaleLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function parseProjectCategories(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_PROJECT_CATEGORIES) throw invalid('invalid_category')
  const ids = value.map((item) => id(item, 'invalid_category'))
  if (new Set(ids).size !== ids.length) throw invalid('invalid_category')
  return ids
}

function parseProjectUrl(value: unknown): string {
  const raw = text(value, 'invalid_url', MAX_PROJECT_LINK_URL_LENGTH)
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`
  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    throw invalid('invalid_url')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw invalid('invalid_url')
  return candidate
}

function parseProjectLinks(value: unknown): ProjectLinkDraft[] {
  if (!Array.isArray(value) || value.length > MAX_PROJECT_LINKS) throw invalid('invalid_links')
  return value.map((item) => {
    const link = asObject(item, 'invalid_links')
    return {
      title: projectText(link.title ?? '', 'invalid_links', MAX_PROJECT_LINK_TITLE_LENGTH),
      url: parseProjectUrl(link.url),
    }
  })
}

const COVER_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/

function parseProjectCover(value: unknown): string {
  if (value === null || value === '') return ''
  if (
    typeof value !== 'string' ||
    value.length > MAX_PROJECT_COVER_LENGTH ||
    !COVER_PATTERN.test(value)
  ) {
    throw invalid('invalid_cover')
  }
  return value
}

function parseProjectCreate(body: Body): ProjectDraft {
  return {
    name: text(body.name, 'invalid_name', MAX_PROJECT_NAME_LENGTH),
    description: projectText(body.description ?? '', 'invalid_description', MAX_PROJECT_DESCRIPTION_LENGTH),
    agents: field(body, 'agents', parseProjectAgents) ?? [],
    versionLabel: projectText(body.versionLabel ?? '', 'invalid_version_label', MAX_PROJECT_SHORT_TEXT_LENGTH),
    techStack: projectText(body.techStack ?? '', 'invalid_tech_stack', MAX_PROJECT_SHORT_TEXT_LENGTH),
    localPath: projectText(body.localPath ?? '', 'invalid_local_path', MAX_PROJECT_SHORT_TEXT_LENGTH),
    envNotes: projectText(body.envNotes ?? '', 'invalid_env_notes', MAX_PROJECT_TEXT_LENGTH),
    notes: projectText(body.notes ?? '', 'invalid_notes', MAX_PROJECT_TEXT_LENGTH),
    clientName: projectText(body.clientName ?? '', 'invalid_client_name', MAX_PROJECT_SHORT_TEXT_LENGTH),
    startedOn: parseProjectDay(body.startedOn ?? ''),
    deliveredOn: parseProjectDay(body.deliveredOn ?? ''),
    status: field(body, 'status', parseProjectStatus) ?? 'not_started',
    categoryIds: field(body, 'categoryIds', parseProjectCategories) ?? [],
    links: field(body, 'links', parseProjectLinks) ?? [],
    cover: field(body, 'cover', parseProjectCover) ?? '',
  }
}

function parseProjectPatch(body: Body): ProjectPatch {
  return {
    name: field(body, 'name', (value) => text(value, 'invalid_name', MAX_PROJECT_NAME_LENGTH)),
    description: field(body, 'description', (value) =>
      projectText(value, 'invalid_description', MAX_PROJECT_DESCRIPTION_LENGTH),
    ),
    agents: field(body, 'agents', parseProjectAgents),
    versionLabel: field(body, 'versionLabel', (value) =>
      projectText(value, 'invalid_version_label', MAX_PROJECT_SHORT_TEXT_LENGTH),
    ),
    techStack: field(body, 'techStack', (value) =>
      projectText(value, 'invalid_tech_stack', MAX_PROJECT_SHORT_TEXT_LENGTH),
    ),
    localPath: field(body, 'localPath', (value) =>
      projectText(value, 'invalid_local_path', MAX_PROJECT_SHORT_TEXT_LENGTH),
    ),
    envNotes: field(body, 'envNotes', (value) =>
      projectText(value, 'invalid_env_notes', MAX_PROJECT_TEXT_LENGTH),
    ),
    notes: field(body, 'notes', (value) => projectText(value, 'invalid_notes', MAX_PROJECT_TEXT_LENGTH)),
    clientName: field(body, 'clientName', (value) =>
      projectText(value, 'invalid_client_name', MAX_PROJECT_SHORT_TEXT_LENGTH),
    ),
    startedOn: field(body, 'startedOn', parseProjectDay),
    deliveredOn: field(body, 'deliveredOn', parseProjectDay),
    status: field(body, 'status', parseProjectStatus),
    categoryIds: field(body, 'categoryIds', parseProjectCategories),
    links: field(body, 'links', parseProjectLinks),
    cover: field(body, 'cover', parseProjectCover),
  }
}

async function routeProjects(
  userId: string,
  method: string,
  parts: string[],
  body: Body,
  query: URLSearchParams,
): Promise<RouteResult> {
  // parts: ['projects', id or 'export' or 'choices']
  const resourceId = parts[1]

  if (parts.length === 1 && method === 'GET') {
    const rawCategory = query.get('category')
    const categoryId =
      rawCategory === null || rawCategory === '' || rawCategory === 'all'
        ? null
        : id(rawCategory, 'invalid_category')
    return ok(await listProjects(userId, categoryId))
  }
  if (parts.length === 1 && method === 'POST') {
    return created(await createProject(userId, parseProjectCreate(body)))
  }
  if (parts.length === 2 && resourceId === 'export' && method === 'GET') {
    return ok(await exportProjects(userId))
  }
  if (parts.length === 2 && resourceId === 'choices' && method === 'GET') {
    return ok(await listProjectChoices(userId))
  }
  if (parts.length === 2 && resourceId === 'choices' && method === 'PUT') {
    const categoryId = id(body.categoryId, 'invalid_category')
    const projectId = id(body.projectId, 'invalid_id')
    const reason =
      body.reason === undefined
        ? ''
        : projectText(body.reason, 'invalid_reason', MAX_PROJECT_CHOICE_REASON_LENGTH)
    return ok(await setProjectChoice(userId, categoryId, projectId, reason))
  }
  if (parts.length === 2 && resourceId === 'choices' && method === 'DELETE') {
    const categoryId = id(query.get('category'), 'invalid_category')
    await clearProjectChoice(userId, categoryId)
    return noContent
  }
  if (parts.length === 2) {
    const projectId = id(resourceId, 'invalid_id')
    if (method === 'GET') return ok(await getProject(userId, projectId))
    if (method === 'PATCH') return ok(await updateProject(userId, projectId, parseProjectPatch(body)))
    if (method === 'DELETE') {
      await deleteProject(userId, projectId)
      return noContent
    }
  }

  throw new ApiError(404, 'not_found')
}

const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/

function decodedBase64Size(data: string): number {
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0
  return Math.floor((data.length * 3) / 4) - padding
}

function parseDocumentData(value: unknown): string {
  if (typeof value !== 'string' || value === '' || value.length % 4 !== 0 || !BASE64_PATTERN.test(value)) {
    throw invalid('invalid_file')
  }
  const size = decodedBase64Size(value)
  if (size <= 0) throw invalid('invalid_file')
  if (size > MAX_DOCUMENT_BYTES) throw new ApiError(413, 'file_too_large')
  return value
}

async function routeDocuments(
  userId: string,
  method: string,
  parts: string[],
  body: Body,
): Promise<RouteResult> {
  const resourceId = parts[1]
  const child = parts[2]

  if (parts.length === 1 && method === 'GET') return ok(await listDocuments(userId))
  if (parts.length === 1 && method === 'POST') {
    const title = text(body.title, 'invalid_title', MAX_DOCUMENT_TITLE_LENGTH)
    const originalName = text(body.originalName, 'invalid_name', MAX_DOCUMENT_NAME_LENGTH)
    const mimeType =
      body.mimeType === undefined || body.mimeType === ''
        ? ''
        : text(body.mimeType, 'invalid_mime', MAX_DOCUMENT_MIME_LENGTH)
    const data = parseDocumentData(body.data)
    return created(await createDocument(userId, { title, originalName, mimeType, data }, decodedBase64Size(data)))
  }
  if (parts.length === 3 && child === 'content' && method === 'GET') {
    return ok(await getDocumentContent(userId, id(resourceId, 'invalid_id')))
  }
  if (parts.length === 2) {
    const documentId = id(resourceId, 'invalid_id')
    if (method === 'GET') return ok(await getDocument(userId, documentId))
    if (method === 'PATCH') {
      const title = text(body.title, 'invalid_title', MAX_DOCUMENT_TITLE_LENGTH)
      return ok(await renameDocument(userId, documentId, title))
    }
    if (method === 'DELETE') {
      await deleteDocument(userId, documentId)
      return noContent
    }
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

// ----- Auth -----

function publicUser(user: UserRecord): { id: string; phone: string; name: string } {
  return { id: user.id, phone: user.phone, name: user.name }
}

function authCookieHeaders(request: Request, userId: string): Record<string, string> {
  const config = getSessionSecret()
  const secure = requestIsHttps(request)
  return {
    'Set-Cookie': sessionCookie(
      createSessionToken(config, userId),
      SESSION_MAX_AGE_SECONDS,
      secure,
    ),
  }
}

/**
 * /api/auth/* — registration, login, password reset, and session introspection.
 * These routes do not require an existing session.
 */
async function handleAuth(request: Request, segments: string[]): Promise<Response> {
  const action = segments[1]
  if (segments.length !== 2) throw new ApiError(404, 'not_found')

  const config = getSessionSecret()

  if (action === 'session' && request.method === 'GET') {
    const session = readSessionUser(config, readSessionCookie(request.headers.get('cookie')))
    if (!session) return jsonResponse(200, { authenticated: false })
    const user = await findUserById(session.id)
    if (!user) return jsonResponse(200, { authenticated: false })
    return jsonResponse(200, { authenticated: true, user: publicUser(user) })
  }

  if (action === 'register' && request.method === 'POST') {
    const body = asObject(await readJsonBody(request))
    const phone = requireNormalizedPhone(body.phone)
    const password = requirePassword(body.password)
    const name = requireUserName(body.name)
    const user = await createUser({ phone, password, name })
    return jsonResponse(201, { user: publicUser(user) }, authCookieHeaders(request, user.id))
  }

  if (action === 'login' && request.method === 'POST') {
    const body = asObject(await readJsonBody(request))
    const phone = requireNormalizedPhone(body.phone)
    const password = requirePassword(body.password)
    const user = await authenticateUser(phone, password)
    return jsonResponse(200, { ok: true, user: publicUser(user) }, authCookieHeaders(request, user.id))
  }

  if (action === 'logout' && request.method === 'POST') {
    return jsonResponse(204, undefined, {
      'Set-Cookie': sessionCookie('', 0, requestIsHttps(request)),
    })
  }

  if (action === 'forgot' && request.method === 'POST') {
    const body = asObject(await readJsonBody(request))
    const phone = requireNormalizedPhone(body.phone)
    const code = await createAndStoreOtp(phone)
    if (code !== null) await sendOtpSms(phone, code)
    return jsonResponse(200, { ok: true })
  }

  if (action === 'reset' && request.method === 'POST') {
    const body = asObject(await readJsonBody(request))
    const phone = requireNormalizedPhone(body.phone)
    const password = requirePassword(body.password)
    const code = typeof body.code === 'string' ? body.code.trim() : ''
    if (code === '') throw new ApiError(400, 'invalid_otp')
    await resetPasswordWithOtp({ phone, code, password })
    return jsonResponse(200, { ok: true })
  }

  throw new ApiError(404, 'not_found')
}

/** Returns the authenticated user's id, or rejects with 401. */
function requireUser(request: Request): string {
  const session = readSessionUser(
    getSessionSecret(),
    readSessionCookie(request.headers.get('cookie')),
  )
  if (!session) throw new ApiError(401, 'unauthorized')
  return session.id
}

/** Handles every request under /api. Responses are always JSON. */
export async function handleRequest(request: Request): Promise<Response> {
  try {
    const segments = apiSegments(request)
    if (segments[0] === 'auth') return await handleAuth(request, segments)

    const userId = requireUser(request)

    const method = request.method
    const body =
      method === 'POST' || method === 'PATCH' || method === 'PUT'
        ? asObject(await readJsonBody(request))
        : {}
    const query = new URL(request.url).searchParams
    const result =
      segments[0] === 'marketing'
        ? await routeMarketing(userId, method, segments, body, query)
        : segments[0] === 'projects'
          ? await routeProjects(userId, method, segments, body, query)
          : segments[0] === 'files'
            ? await routeDocuments(userId, method, segments, body)
            : segments[0] === 'backup' && segments.length === 1 && method === 'GET'
              ? ok(await exportAccountBackup(userId))
              : await route(userId, method, segments, body, query)
    return jsonResponse(result.status, result.data)
  } catch (error) {
    if (error instanceof ApiError) {
      return jsonResponse(error.status, { error: error.code })
    }
    console.error('[api] unexpected error:', error)
    return jsonResponse(500, { error: 'server_error' })
  }
}
