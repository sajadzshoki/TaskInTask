import { api } from './api'
import type { Priority, Task } from './types'

/**
 * Tasks used to live in this browser's localStorage. On first load they are
 * copied into the database and the old key is removed, so no data is lost.
 */
const LEGACY_TASKS_KEY = 'personal-task-manager-v1'

interface LegacySubtask {
  id: string
  title: string
  completed: boolean
}

interface LegacyTask {
  id: string
  title: string
  description: string
  priority: Priority
  completed: boolean
  createdAt: number
  updatedAt: number
  subtasks: LegacySubtask[]
}

function isLegacySubtask(value: unknown): value is LegacySubtask {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return typeof v.id === 'string' && typeof v.title === 'string' && typeof v.completed === 'boolean'
}

function isLegacyTask(value: unknown): value is LegacyTask {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    typeof v.id === 'string' &&
    typeof v.title === 'string' &&
    typeof v.description === 'string' &&
    (v.priority === 'high' || v.priority === 'medium' || v.priority === 'low') &&
    typeof v.completed === 'boolean' &&
    typeof v.createdAt === 'number' &&
    typeof v.updatedAt === 'number' &&
    Array.isArray(v.subtasks) &&
    v.subtasks.every(isLegacySubtask)
  )
}

function toTask(legacy: LegacyTask): Task {
  return {
    id: legacy.id,
    title: legacy.title,
    description: legacy.description,
    priority: legacy.priority,
    status: legacy.completed ? 'completed' : 'not_started',
    categoryId: null,
    createdAt: new Date(legacy.createdAt).toISOString(),
    updatedAt: new Date(legacy.updatedAt).toISOString(),
    subtasks: legacy.subtasks.map(({ id, title, completed }) => ({ id, title, completed })),
    prompts: [],
  }
}

export async function importLegacyTasks(): Promise<void> {
  let raw: string | null
  try {
    raw = localStorage.getItem(LEGACY_TASKS_KEY)
  } catch {
    return
  }
  if (!raw) return

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return // Unreadable legacy data is left untouched.
  }
  if (!Array.isArray(parsed)) return

  const tasks = parsed.filter(isLegacyTask).map(toTask)
  if (tasks.length > 0) {
    // Throws when the server is unreachable; the key is then kept for next time.
    await api.importData({ categories: [], tasks })
  }

  try {
    localStorage.removeItem(LEGACY_TASKS_KEY)
  } catch {
    // Storage unavailable: the import is idempotent, so a repeat is harmless.
  }
}
