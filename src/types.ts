// The browser app and the API server share one domain model.
import type { TaskDraft } from '../shared/model'

export * from '../shared/model'

/** A change to an existing task: form fields, or the favourite flag toggled from the card. */
export type TaskChange = Partial<TaskDraft> & { favorite?: boolean }
