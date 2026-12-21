import {
  TASK_PAGE_SIZE,
  type AppState,
  type Category,
  type Task,
  type TaskChange,
  type TaskDraft,
  type TaskListFilters,
  type TaskPage,
  type WorkspaceState,
} from './types'
import type {
  MarketingApp,
  MarketingContact,
  MarketingContactDraft,
  MarketingContactFilters,
  MarketingContactPage,
  MarketingExportState,
  MarketingWorkspaceState,
} from '../shared/marketing'
import { dayRangeToInstants } from './dateUtils'
import {
  CACHE_KEYS,
  afterWrite,
  cachedRead,
  clearCache,
  peekCache,
  writeCache,
} from './dataCache'
import type { Project, ProjectChoice, ProjectDraft, ProjectExportState } from '../shared/projects'
import type { DocumentContent, DocumentDraft, DocumentRecord } from '../shared/documents'

export interface AuthUser {
  id: string
  phone: string
  name: string
}

/** Thrown for any failed request; `code` is the server's machine-readable error. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code)
  }
}

let unauthorizedHandler: (() => void) | null = null

/** Called when the server reports that the session has ended. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'network')
  }

  if (response.status === 204) return undefined as T

  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    // Non-JSON body: handled by the status check below.
  }

  if (!response.ok) {
    const code =
      typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string'
        ? data.error
        : 'request_failed'
    if (response.status === 401 && code === 'unauthorized') {
      clearCache()
      unauthorizedHandler?.()
    }
    throw new ApiError(response.status, code)
  }
  return data as T
}

const segment = (value: string) => encodeURIComponent(value)

const TASK_DATA = [CACHE_KEYS.workspace, CACHE_KEYS.tasks]
const CATEGORY_DATA = [CACHE_KEYS.workspace, CACHE_KEYS.tasks, CACHE_KEYS.projects, CACHE_KEYS.projectChoices]
const PROJECT_DATA = [CACHE_KEYS.projects, CACHE_KEYS.projectChoices]
const DOCUMENT_DATA = [CACHE_KEYS.documents]
const MARKETING_DATA = [CACHE_KEYS.marketingState, CACHE_KEYS.marketingContacts]

/** Cache key for the full task list matching a set of filters. */
export function taskListCacheKey(filters: TaskListFilters): string {
  return `${CACHE_KEYS.tasks}${JSON.stringify(filters)}`
}

/** Cache key for the full marketing contact list matching a set of filters. */
export function marketingListCacheKey(filters: MarketingContactFilters): string {
  return `${CACHE_KEYS.marketingContacts}${JSON.stringify(filters)}`
}

async function startSession<T>(requestPromise: Promise<T>): Promise<T> {
  const result = await requestPromise
  clearCache()
  return result
}

export const api = {
  session: {
    check: () =>
      request<{ authenticated: boolean; user?: AuthUser }>('GET', '/auth/session'),
    login: (input: { phone: string; password: string }) =>
      startSession(request<{ ok: true; user: AuthUser }>('POST', '/auth/login', input)),
    register: (input: { phone: string; password: string; name: string }) =>
      startSession(request<{ user: AuthUser }>('POST', '/auth/register', input)),
    forgot: (phone: string) => request<{ ok: true }>('POST', '/auth/forgot', { phone }),
    reset: (input: { phone: string; code: string; password: string }) =>
      request<{ ok: true }>('POST', '/auth/reset', input),
    logout: async () => {
      try {
        await request<void>('POST', '/auth/logout')
      } finally {
        clearCache()
      }
    },
  },

  loadState: (force = false) =>
    cachedRead(CACHE_KEYS.workspace, () => request<WorkspaceState>('GET', '/state'), force),

  /** One page of tasks. Empty filter values are left out of the query string. */
  listTasks: (filters: TaskListFilters, page: number) => {
    const params = new URLSearchParams({ page: String(page) })
    if (filters.categoryId !== null) params.set('category', filters.categoryId)
    if (filters.status !== null) params.set('status', filters.status)
    if (filters.query !== '') params.set('q', filters.query)
    const range = dayRangeToInstants(filters.from, filters.to)
    if (range.from !== '') params.set('from', range.from)
    if (range.before !== '') params.set('before', range.before)
    return request<TaskPage>('GET', `/tasks?${params.toString()}`)
  },

  /** Everything in one category, or all data when `categoryId` is null. */
  exportData: (categoryId: string | null) =>
    request<AppState>('GET', `/export?category=${segment(categoryId ?? 'all')}`),

  /** Every task matching the filters, using the same cache key as the task list. */
  loadAllTasks: (filters: TaskListFilters, force = false) =>
    cachedRead(
      taskListCacheKey(filters),
      async () => {
        const first = await api.listTasks(filters, 1)
        const loaded = [...first.items]
        const pageCount = Math.max(1, Math.ceil(first.total / TASK_PAGE_SIZE))
        for (let pageNumber = 2; pageNumber <= pageCount; pageNumber += 1) {
          const next = await api.listTasks(filters, pageNumber)
          loaded.push(...next.items)
        }
        return loaded
      },
      force,
    ),

  backup: () =>
    request<{
      exportedAt: string
      tasks: AppState
      projects: ProjectExportState
      marketing: MarketingExportState
      files: DocumentContent[]
    }>('GET', '/backup'),

  reorderCategories: (ids: string[]) =>
    afterWrite(request<Category[]>('POST', '/categories/reorder', { ids }), ...CATEGORY_DATA),

  createCategory: (input: { name: string; color: string }) =>
    afterWrite(request<Category>('POST', '/categories', input), ...CATEGORY_DATA),
  updateCategory: (id: string, patch: Partial<Pick<Category, 'name' | 'color'>>) =>
    afterWrite(request<Category>('PATCH', `/categories/${segment(id)}`, patch), ...CATEGORY_DATA),
  deleteCategory: (id: string) =>
    afterWrite(request<void>('DELETE', `/categories/${segment(id)}`), ...CATEGORY_DATA),

  createTask: (draft: TaskDraft) => afterWrite(request<Task>('POST', '/tasks', draft), ...TASK_DATA),
  updateTask: (id: string, patch: TaskChange) =>
    afterWrite(request<Task>('PATCH', `/tasks/${segment(id)}`, patch), ...TASK_DATA),
  deleteTask: (id: string) =>
    afterWrite(request<void>('DELETE', `/tasks/${segment(id)}`), ...TASK_DATA),

  createSubtask: (taskId: string, title: string) =>
    afterWrite(request<Task>('POST', `/tasks/${segment(taskId)}/subtasks`, { title }), ...TASK_DATA),
  updateSubtask: (id: string, patch: { title?: string; completed?: boolean }) =>
    afterWrite(request<Task>('PATCH', `/subtasks/${segment(id)}`, patch), ...TASK_DATA),
  deleteSubtask: (id: string) =>
    afterWrite(request<Task>('DELETE', `/subtasks/${segment(id)}`), ...TASK_DATA),

  createPrompt: (taskId: string, input: { title: string; content: string }) =>
    afterWrite(request<Task>('POST', `/tasks/${segment(taskId)}/prompts`, input), ...TASK_DATA),
  updatePrompt: (id: string, patch: { title?: string; content?: string; executed?: boolean }) =>
    afterWrite(request<Task>('PATCH', `/prompts/${segment(id)}`, patch), ...TASK_DATA),
  deletePrompt: (id: string) =>
    afterWrite(request<Task>('DELETE', `/prompts/${segment(id)}`), ...TASK_DATA),

  importData: (payload: { categories: Category[]; tasks: Task[] }) =>
    afterWrite(request<{ ok: true }>('POST', '/import', payload), ...CATEGORY_DATA),

  marketing: {
    loadState: (force = false) =>
      cachedRead(
        CACHE_KEYS.marketingState,
        () => request<MarketingWorkspaceState>('GET', '/marketing/state'),
        force,
      ),

    listContacts: (filters: MarketingContactFilters, page: number) => {
      const params = new URLSearchParams({ page: String(page) })
      if (filters.purpose !== null) params.set('purpose', filters.purpose)
      if (filters.reception !== null) params.set('reception', filters.reception)
      if (filters.appId !== null) params.set('app', filters.appId)
      if (filters.channel !== null) params.set('channel', filters.channel)
      if (filters.query !== '') params.set('q', filters.query)
      return request<MarketingContactPage>('GET', `/marketing/contacts?${params.toString()}`)
    },

    exportData: () => request<MarketingExportState>('GET', '/marketing/export'),

    createApp: (name: string) =>
      afterWrite(request<MarketingApp>('POST', '/marketing/apps', { name }), ...MARKETING_DATA),
    updateApp: (id: string, patch: { name: string }) =>
      afterWrite(
        request<MarketingApp>('PATCH', `/marketing/apps/${segment(id)}`, patch),
        ...MARKETING_DATA,
      ),
    deleteApp: (id: string) =>
      afterWrite(request<void>('DELETE', `/marketing/apps/${segment(id)}`), ...MARKETING_DATA),

    createContact: (draft: MarketingContactDraft) =>
      afterWrite(
        request<MarketingContact>('POST', '/marketing/contacts', draft),
        ...MARKETING_DATA,
      ),
    updateContact: (id: string, patch: Partial<MarketingContactDraft>) =>
      afterWrite(
        request<MarketingContact>('PATCH', `/marketing/contacts/${segment(id)}`, patch),
        ...MARKETING_DATA,
      ),
    deleteContact: (id: string) =>
      afterWrite(request<void>('DELETE', `/marketing/contacts/${segment(id)}`), ...MARKETING_DATA),
  },

  projects: {
    list: async (categoryId: string | null = null, force = false): Promise<Project[]> => {
      const all = await cachedRead(
        CACHE_KEYS.projects,
        () => request<Project[]>('GET', '/projects'),
        force,
      )
      return categoryId ? all.filter((project) => project.categoryIds.includes(categoryId)) : all
    },
    get: async (id: string, force = false): Promise<Project> => {
      if (!force) {
        const cached = peekCache<Project[]>(CACHE_KEYS.projects)?.find((project) => project.id === id)
        if (cached) return cached
      }
      const project = await request<Project>('GET', `/projects/${segment(id)}`)
      const list = peekCache<Project[]>(CACHE_KEYS.projects)
      if (list?.some((item) => item.id === id)) {
        // Keep the cached list consistent with a freshly loaded project.
        writeCache(
          CACHE_KEYS.projects,
          list.map((item) => (item.id === id ? project : item)),
        )
      }
      return project
    },
    create: (draft: ProjectDraft) =>
      afterWrite(request<Project>('POST', '/projects', draft), ...PROJECT_DATA),
    update: (id: string, patch: Partial<ProjectDraft>) =>
      afterWrite(request<Project>('PATCH', `/projects/${segment(id)}`, patch), ...PROJECT_DATA),
    remove: (id: string) =>
      afterWrite(request<void>('DELETE', `/projects/${segment(id)}`), ...PROJECT_DATA),
    exportData: () => request<ProjectExportState>('GET', '/projects/export'),
    choices: (force = false) =>
      cachedRead(CACHE_KEYS.projectChoices, () => request<ProjectChoice[]>('GET', '/projects/choices'), force),
    setChoice: (input: { categoryId: string; projectId: string; reason: string }) =>
      afterWrite(request<ProjectChoice>('PUT', '/projects/choices', input), CACHE_KEYS.projectChoices),
    clearChoice: (categoryId: string) =>
      afterWrite(
        request<void>('DELETE', `/projects/choices?category=${segment(categoryId)}`),
        CACHE_KEYS.projectChoices,
      ),
  },

  files: {
    list: (force = false) =>
      cachedRead(CACHE_KEYS.documents, () => request<DocumentRecord[]>('GET', '/files'), force),
    get: (id: string) => request<DocumentRecord>('GET', `/files/${segment(id)}`),
    content: (id: string) => request<DocumentContent>('GET', `/files/${segment(id)}/content`),
    create: (draft: DocumentDraft) =>
      afterWrite(request<DocumentRecord>('POST', '/files', draft), ...DOCUMENT_DATA),
    rename: (id: string, title: string) =>
      afterWrite(request<DocumentRecord>('PATCH', `/files/${segment(id)}`, { title }), ...DOCUMENT_DATA),
    remove: (id: string) =>
      afterWrite(request<void>('DELETE', `/files/${segment(id)}`), ...DOCUMENT_DATA),
  },
}
