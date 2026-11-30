// Domain model shared by the browser app and the API server.

export const PRIORITIES = ['high', 'medium', 'low'] as const
export type Priority = (typeof PRIORITIES)[number]

export const TASK_STATUSES = [
  'not_started',
  'prompt_provided',
  'prompt_not_provided',
  'completed',
  'tested',
] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

/** Statuses that count as finished work when calculating progress. */
export const DONE_STATUSES: readonly TaskStatus[] = ['completed', 'tested']

export const MAX_TITLE_LENGTH = 200
export const MAX_DESCRIPTION_LENGTH = 2000
export const MAX_PROMPT_LENGTH = 50000
export const MAX_PROMPT_TITLE_LENGTH = 120
export const MAX_CATEGORY_NAME_LENGTH = 60
export const MAX_SUBTASK_TITLE_LENGTH = 200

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

export interface AppState {
  categories: Category[]
  tasks: Task[]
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
