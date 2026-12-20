// Domain model shared by the browser app and the API server.

export const PRIORITIES = ['high', 'medium', 'low'] as const
export type Priority = (typeof PRIORITIES)[number]

export const TASK_STATUSES = [
  'not_started',
  // Stored key kept from the former "پرامپت ارائه شده" status, now shown as "در حال انجام".
  'prompt_provided',
  'completed',
  'backlog',
] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

/** Statuses that count as finished work when calculating progress. */
export const DONE_STATUSES: readonly TaskStatus[] = ['completed']

export const MAX_TITLE_LENGTH = 200
export const MAX_DESCRIPTION_LENGTH = 2000
export const MAX_PROMPT_LENGTH = 50000
export const MAX_PROMPT_TITLE_LENGTH = 120
export const MAX_CATEGORY_NAME_LENGTH = 60
export const MAX_SUBTASK_TITLE_LENGTH = 2000

export interface Category {
  id: string
  name: string
  /** Hex colour, e.g. "#2563eb". */
  color: string
  createdAt: string
  updatedAt: string
}

export interface Subtask {
  id: string
  title: string
  completed: boolean
}

/** A saved prompt. A task can have any number of them. */
export interface Prompt {
  id: string
  /** Optional; empty string when not given. */
  title: string
  content: string
  /** Set by the user once the prompt has been run. */
  executed: boolean
  createdAt: string
  updatedAt: string
}

export interface Task {
  id: string
  title: string
  description: string
  priority: Priority
  status: TaskStatus
  categoryId: string | null
  /** The date and time the task is for (ISO 8601). Defaults to the time it was created. */
  scheduledAt: string
  /** Starred tasks are listed first. */
  favorite: boolean
  createdAt: string
  updatedAt: string
  subtasks: Subtask[]
  prompts: Prompt[]
}

/** Full data set: used for the one-time import and for exports. */
export interface AppState {
  categories: Category[]
  tasks: Task[]
}

/** Tasks per page in the task list. */
export const TASK_PAGE_SIZE = 20

/** Filters applied by the server to the task list. Empty values mean "no filter". */
export interface TaskFilters {
  /** Category id, or null for every category. */
  categoryId: string | null
  status: TaskStatus | null
  /** Inclusive lower bound, as an ISO instant. */
  from: string
  /** Exclusive upper bound, as an ISO instant. */
  before: string
  /** Free-text search over title, description and subtask titles. */
  query: string
}

export interface TaskPage {
  items: Task[]
  /** Number of tasks matching the filters, across all pages. */
  total: number
  page: number
}

/** Counts across all tasks, not affected by filters. */
export interface WorkspaceStats {
  total: number
  /** Task count per category id. Uncategorised tasks are only in `total`. */
  byCategory: Record<string, number>
  byStatus: Record<TaskStatus, number>
  progress: { completed: number; total: number; percent: number }
}

export interface WorkspaceState {
  categories: Category[]
  stats: WorkspaceStats
}

/** Fields editable through the task form. */
export interface TaskDraft {
  title: string
  description: string
  priority: Priority
  status: TaskStatus
  categoryId: string | null
  scheduledAt: string
}
