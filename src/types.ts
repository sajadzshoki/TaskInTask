// The browser app and the API server share one domain model.
import type { TaskDraft, TaskStatus } from '../shared/model'

export * from '../shared/model'

/** A change to an existing task: form fields, or the favourite flag toggled from the card. */
export type TaskChange = Partial<TaskDraft> & { favorite?: boolean }

/** Filters the user picks in the task list. Dates are inclusive "YYYY-MM-DD" local days. */
export interface TaskListFilters {
  /** Category id, or null for "All". */
  categoryId: string | null
  status: TaskStatus | null
  from: string
  to: string
  query: string
}
