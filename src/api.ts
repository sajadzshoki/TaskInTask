import type {
  AppState,
  Category,
  Task,
  TaskChange,
  TaskDraft,
  TaskListFilters,
  TaskPage,
  WorkspaceState,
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
let marketingUnauthorizedHandler: (() => void) | null = null

/** Called when the server reports that the task session has ended. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

/** Called when the server reports that the marketing session has ended. */
export function setMarketingUnauthorizedHandler(handler: (() => void) | null): void {
  marketingUnauthorizedHandler = handler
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
      if (path.startsWith('/marketing')) marketingUnauthorizedHandler?.()
      else unauthorizedHandler?.()
    }
    throw new ApiError(response.status, code)
  }
  return data as T
}

const segment = (value: string) => encodeURIComponent(value)

export const api = {
  session: {
    check: () => request<{ authenticated: boolean }>('GET', '/auth/session'),
    login: (password: string) => request<{ ok: true }>('POST', '/auth/login', { password }),
    logout: () => request<void>('POST', '/auth/logout'),
  },

  loadState: () => request<WorkspaceState>('GET', '/state'),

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

  reorderCategories: (ids: string[]) =>
    request<Category[]>('POST', '/categories/reorder', { ids }),

  createCategory: (input: { name: string; color: string }) =>
    request<Category>('POST', '/categories', input),
  updateCategory: (id: string, patch: Partial<Pick<Category, 'name' | 'color'>>) =>
    request<Category>('PATCH', `/categories/${segment(id)}`, patch),
  deleteCategory: (id: string) => request<void>('DELETE', `/categories/${segment(id)}`),

  createTask: (draft: TaskDraft) => request<Task>('POST', '/tasks', draft),
  updateTask: (id: string, patch: TaskChange) =>
    request<Task>('PATCH', `/tasks/${segment(id)}`, patch),
  deleteTask: (id: string) => request<void>('DELETE', `/tasks/${segment(id)}`),

  createSubtask: (taskId: string, title: string) =>
    request<Task>('POST', `/tasks/${segment(taskId)}/subtasks`, { title }),
  updateSubtask: (id: string, patch: { title?: string; completed?: boolean }) =>
    request<Task>('PATCH', `/subtasks/${segment(id)}`, patch),
  deleteSubtask: (id: string) => request<Task>('DELETE', `/subtasks/${segment(id)}`),

  createPrompt: (taskId: string, input: { title: string; content: string }) =>
    request<Task>('POST', `/tasks/${segment(taskId)}/prompts`, input),
  updatePrompt: (id: string, patch: { title?: string; content?: string; executed?: boolean }) =>
    request<Task>('PATCH', `/prompts/${segment(id)}`, patch),
  deletePrompt: (id: string) => request<Task>('DELETE', `/prompts/${segment(id)}`),

  importData: (payload: { categories: Category[]; tasks: Task[] }) =>
    request<{ ok: true }>('POST', '/import', payload),

  marketing: {
    session: {
      check: () => request<{ authenticated: boolean }>('GET', '/marketing/auth/session'),
      login: (password: string) =>
        request<{ ok: true }>('POST', '/marketing/auth/login', { password }),
      logout: () => request<void>('POST', '/marketing/auth/logout'),
    },

    loadState: () => request<MarketingWorkspaceState>('GET', '/marketing/state'),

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

    createApp: (name: string) => request<MarketingApp>('POST', '/marketing/apps', { name }),
    updateApp: (id: string, patch: { name: string }) =>
      request<MarketingApp>('PATCH', `/marketing/apps/${segment(id)}`, patch),
    deleteApp: (id: string) => request<void>('DELETE', `/marketing/apps/${segment(id)}`),

    createContact: (draft: MarketingContactDraft) =>
      request<MarketingContact>('POST', '/marketing/contacts', draft),
    updateContact: (id: string, patch: Partial<MarketingContactDraft>) =>
      request<MarketingContact>('PATCH', `/marketing/contacts/${segment(id)}`, patch),
    deleteContact: (id: string) => request<void>('DELETE', `/marketing/contacts/${segment(id)}`),
  },
}
