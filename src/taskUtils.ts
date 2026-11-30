import { toLocalDateKey } from './dateUtils'
import { DONE_STATUSES, type Task, type TaskStatus } from './types'

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']

/** Convert Latin digits to Persian (extended Arabic-Indic) digits. */
export function toPersianDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)])
}

export function isTaskDone(task: Task): boolean {
  return DONE_STATUSES.includes(task.status)
}

export interface Progress {
  completed: number
  total: number
  percent: number
}

/**
 * Progress of a single task: based on its subtasks, or on its own status
 * (completed / tested) when it has no subtasks. Nothing propagates between
 * a task and its subtasks.
 */
export function getTaskProgress(task: Task): Progress {
  if (task.subtasks.length === 0) {
    const done = isTaskDone(task)
    return { completed: done ? 1 : 0, total: 1, percent: done ? 100 : 0 }
  }
  const completed = task.subtasks.filter((subtask) => subtask.completed).length
  const total = task.subtasks.length
  return { completed, total, percent: Math.round((completed / total) * 100) }
}

/** Aggregate progress across all tasks. */
export function getOverallProgress(tasks: Task[]): Progress {
  let completed = 0
  let total = 0
  for (const task of tasks) {
    const progress = getTaskProgress(task)
    completed += progress.completed
    total += progress.total
  }
  return { completed, total, percent: total === 0 ? 0 : Math.round((completed / total) * 100) }
}

/** Keeps tasks in the given category; `null` means "All". */
export function filterByCategory(tasks: Task[], categoryId: string | null): Task[] {
  if (categoryId === null) return tasks
  return tasks.filter((task) => task.categoryId === categoryId)
}

/** Keeps tasks with the given status; `null` means any status. */
export function filterByStatus(tasks: Task[], status: TaskStatus | null): Task[] {
  if (status === null) return tasks
  return tasks.filter((task) => task.status === status)
}

/**
 * Keeps tasks whose local date falls between `from` and `to` (both "YYYY-MM-DD",
 * both inclusive). An empty bound is open.
 */
export function filterByDate(tasks: Task[], from: string, to: string): Task[] {
  if (from === '' && to === '') return tasks
  return tasks.filter((task) => {
    const day = toLocalDateKey(task.scheduledAt)
    return (from === '' || day >= from) && (to === '' || day <= to)
  })
}

/** Read-only search across task title, description and subtask titles. */
export function filterTasks(tasks: Task[], query: string): Task[] {
  const q = query.trim().toLowerCase()
  if (!q) return tasks
  return tasks.filter(
    (task) =>
      task.title.toLowerCase().includes(q) ||
      task.description.toLowerCase().includes(q) ||
      task.subtasks.some((subtask) => subtask.title.toLowerCase().includes(q)),
  )
}

/** Starred tasks first. Keeps the existing order inside each group. */
export function favoritesFirst(tasks: Task[]): Task[] {
  return [...tasks.filter((task) => task.favorite), ...tasks.filter((task) => !task.favorite)]
}
