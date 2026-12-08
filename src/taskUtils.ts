import { DONE_STATUSES, type Task } from './types'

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
