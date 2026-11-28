import { randomUUID } from 'node:crypto'
import type {
  AppState,
  Category,
  Priority,
  Prompt,
  Subtask,
  Task,
  TaskDraft,
  TaskStatus,
} from '../shared/model.js'
import { getDb } from './db.js'
import { ApiError } from './errors.js'

type Param = string | number | null

interface CategoryRow {
  id: string
  name: string
  color: string
  created_at: string
  updated_at: string
}

interface TaskRow {
  id: string
  title: string
  description: string
  priority: Priority
  status: TaskStatus
  category_id: string | null
  created_at: string
  updated_at: string
}

interface SubtaskRow {
  id: string
  task_id: string
  title: string
  completed: number
  position: number
  created_at: string
}

interface PromptRow {
  id: string
  task_id: string
  title: string
  content: string
  position: number
  created_at: string
  updated_at: string
}

export interface CategoryInput {
  name: string
  color: string
}

export type CategoryPatch = Partial<CategoryInput>

export type TaskInput = TaskDraft

export type TaskPatch = Partial<TaskDraft>

export interface SubtaskPatch {
  title?: string
  completed?: boolean
}

export interface PromptInput {
  title: string
  content: string
}

export type PromptPatch = Partial<PromptInput>

/** Full records (with ids and timestamps) used for the one-time local import. */
export interface ImportPayload {
  categories: Category[]
  tasks: Task[]
}

const now = () => new Date().toISOString()

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toSubtask(row: SubtaskRow): Subtask {
  return { id: row.id, title: row.title, completed: row.completed === 1 }
}

function toPrompt(row: PromptRow): Prompt {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toTask(row: TaskRow, subtasks: Subtask[], prompts: Prompt[]): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    priority: row.priority,
    status: row.status,
    categoryId: row.category_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    subtasks,
    prompts,
  }
}

function notFound(): ApiError {
  return new ApiError(404, 'not_found')
}

function exists(table: 'categories' | 'tasks' | 'subtasks' | 'prompts', id: string): boolean {
  const row = getDb().prepare(`SELECT 1 AS found FROM ${table} WHERE id = ?`).get(id)
  return row !== undefined
}

function assertCategoryExists(categoryId: string | null): void {
  if (categoryId !== null && !exists('categories', categoryId)) {
    throw new ApiError(400, 'unknown_category')
  }
}

/** Updates only the fields that are defined. Keys are internal column names. */
function updateRow(
  table: 'categories' | 'tasks' | 'subtasks' | 'prompts',
  id: string,
  changes: Record<string, Param | undefined>,
): void {
  const entries = Object.entries(changes).filter(
    (entry): entry is [string, Param] => entry[1] !== undefined,
  )
  if (entries.length === 0) return
  const assignments = entries.map(([column]) => `${column} = ?`).join(', ')
  getDb()
    .prepare(`UPDATE ${table} SET ${assignments} WHERE id = ?`)
    .run(...entries.map(([, value]) => value), id)
}

/** Loads tasks with their subtasks and prompts: all tasks (newest first) or a single one. */
function fetchTasks(taskId?: string): Task[] {
  const db = getDb()
  const taskRows = (
    taskId === undefined
      ? db.prepare('SELECT * FROM tasks ORDER BY created_at DESC, rowid DESC').all()
      : db.prepare('SELECT * FROM tasks WHERE id = ?').all(taskId)
  ) as unknown as TaskRow[]

  if (taskRows.length === 0) return []

  const subtaskRows = (
    taskId === undefined
      ? db.prepare('SELECT * FROM subtasks ORDER BY position ASC, rowid ASC').all()
      : db.prepare('SELECT * FROM subtasks WHERE task_id = ? ORDER BY position ASC, rowid ASC').all(taskId)
  ) as unknown as SubtaskRow[]

  const promptRows = (
    taskId === undefined
      ? db.prepare('SELECT * FROM prompts ORDER BY position ASC, rowid ASC').all()
      : db.prepare('SELECT * FROM prompts WHERE task_id = ? ORDER BY position ASC, rowid ASC').all(taskId)
  ) as unknown as PromptRow[]

  const subtasksByTask = new Map<string, Subtask[]>()
  for (const row of subtaskRows) {
    const list = subtasksByTask.get(row.task_id) ?? []
    list.push(toSubtask(row))
    subtasksByTask.set(row.task_id, list)
  }

  const promptsByTask = new Map<string, Prompt[]>()
  for (const row of promptRows) {
    const list = promptsByTask.get(row.task_id) ?? []
    list.push(toPrompt(row))
    promptsByTask.set(row.task_id, list)
  }

  return taskRows.map((row) =>
    toTask(row, subtasksByTask.get(row.id) ?? [], promptsByTask.get(row.id) ?? []),
  )
}

function getTaskOrThrow(taskId: string): Task {
  const task = fetchTasks(taskId)[0]
  if (!task) throw notFound()
  return task
}

function touchTask(taskId: string): void {
  getDb().prepare('UPDATE tasks SET updated_at = ? WHERE id = ?').run(now(), taskId)
}

function taskIdOfRow(table: 'subtasks' | 'prompts', id: string): string {
  const row = getDb().prepare(`SELECT task_id FROM ${table} WHERE id = ?`).get(id) as
    | { task_id: string }
    | undefined
  if (!row) throw notFound()
  return row.task_id
}

export function getState(): AppState {
  const categories = (
    getDb().prepare('SELECT * FROM categories ORDER BY created_at ASC, rowid ASC').all() as unknown as CategoryRow[]
  ).map(toCategory)
  return { categories, tasks: fetchTasks() }
}

// ----- Categories -----

export function createCategory(input: CategoryInput): Category {
  const id = randomUUID()
  const timestamp = now()
  getDb()
    .prepare('INSERT INTO categories (id, name, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, input.name, input.color, timestamp, timestamp)
  return toCategory(
    getDb().prepare('SELECT * FROM categories WHERE id = ?').get(id) as unknown as CategoryRow,
  )
}

export function updateCategory(id: string, patch: CategoryPatch): Category {
  if (!exists('categories', id)) throw notFound()
  updateRow('categories', id, { name: patch.name, color: patch.color, updated_at: now() })
  return toCategory(
    getDb().prepare('SELECT * FROM categories WHERE id = ?').get(id) as unknown as CategoryRow,
  )
}

/** Deleting a category keeps its tasks; they become uncategorised (ON DELETE SET NULL). */
export function deleteCategory(id: string): void {
  if (!exists('categories', id)) throw notFound()
  getDb().prepare('DELETE FROM categories WHERE id = ?').run(id)
}

// ----- Tasks -----

export function createTask(input: TaskInput): Task {
  assertCategoryExists(input.categoryId)
  const id = randomUUID()
  const timestamp = now()
  getDb()
    .prepare(
      `INSERT INTO tasks (id, title, description, priority, status, category_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      input.title,
      input.description,
      input.priority,
      input.status,
      input.categoryId,
      timestamp,
      timestamp,
    )
  return getTaskOrThrow(id)
}

export function updateTask(id: string, patch: TaskPatch): Task {
  if (!exists('tasks', id)) throw notFound()
  if (patch.categoryId !== undefined) assertCategoryExists(patch.categoryId)
  updateRow('tasks', id, {
    title: patch.title,
    description: patch.description,
    priority: patch.priority,
    status: patch.status,
    category_id: patch.categoryId,
    updated_at: now(),
  })
  return getTaskOrThrow(id)
}

/** Deletes the task with its subtasks and prompts (ON DELETE CASCADE). */
export function deleteTask(id: string): void {
  if (!exists('tasks', id)) throw notFound()
  getDb().prepare('DELETE FROM tasks WHERE id = ?').run(id)
}

// ----- Subtasks -----

export function createSubtask(taskId: string, title: string): Task {
  if (!exists('tasks', taskId)) throw notFound()
  const next = getDb()
    .prepare('SELECT COALESCE(MAX(position), 0) + 1 AS next FROM subtasks WHERE task_id = ?')
    .get(taskId) as unknown as { next: number }
  getDb()
    .prepare('INSERT INTO subtasks (id, task_id, title, completed, position, created_at) VALUES (?, ?, ?, 0, ?, ?)')
    .run(randomUUID(), taskId, title, next.next, now())
  touchTask(taskId)
  return getTaskOrThrow(taskId)
}

/** Returns the parent task so the client can refresh it in one step. */
export function updateSubtask(id: string, patch: SubtaskPatch): Task {
  const taskId = taskIdOfRow('subtasks', id)
  updateRow('subtasks', id, {
    title: patch.title,
    completed: patch.completed === undefined ? undefined : patch.completed ? 1 : 0,
  })
  touchTask(taskId)
  return getTaskOrThrow(taskId)
}

export function deleteSubtask(id: string): Task {
  const taskId = taskIdOfRow('subtasks', id)
  getDb().prepare('DELETE FROM subtasks WHERE id = ?').run(id)
  touchTask(taskId)
  return getTaskOrThrow(taskId)
}

// ----- Prompts -----

export function createPrompt(taskId: string, input: PromptInput): Task {
  if (!exists('tasks', taskId)) throw notFound()
  const next = getDb()
    .prepare('SELECT COALESCE(MAX(position), 0) + 1 AS next FROM prompts WHERE task_id = ?')
    .get(taskId) as unknown as { next: number }
  const timestamp = now()
  getDb()
    .prepare(
      `INSERT INTO prompts (id, task_id, title, content, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(randomUUID(), taskId, input.title, input.content, next.next, timestamp, timestamp)
  touchTask(taskId)
  return getTaskOrThrow(taskId)
}

export function updatePrompt(id: string, patch: PromptPatch): Task {
  const taskId = taskIdOfRow('prompts', id)
  updateRow('prompts', id, {
    title: patch.title,
    content: patch.content,
    updated_at: now(),
  })
  touchTask(taskId)
  return getTaskOrThrow(taskId)
}

export function deletePrompt(id: string): Task {
  const taskId = taskIdOfRow('prompts', id)
  getDb().prepare('DELETE FROM prompts WHERE id = ?').run(id)
  touchTask(taskId)
  return getTaskOrThrow(taskId)
}

// ----- Import -----

/**
 * Merges records from a browser's old localStorage data. Existing rows are
 * kept untouched (INSERT OR IGNORE), so importing twice is harmless.
 */
export function importData(payload: ImportPayload): void {
  const db = getDb()
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const category of payload.categories) {
      db.prepare(
        'INSERT OR IGNORE INTO categories (id, name, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      ).run(category.id, category.name, category.color, category.createdAt, category.updatedAt)
    }
    for (const task of payload.tasks) {
      const categoryId =
        task.categoryId !== null && exists('categories', task.categoryId) ? task.categoryId : null
      db.prepare(
        `INSERT OR IGNORE INTO tasks (id, title, description, priority, status, category_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        task.id,
        task.title,
        task.description,
        task.priority,
        task.status,
        categoryId,
        task.createdAt,
        task.updatedAt,
      )
      task.subtasks.forEach((subtask, index) => {
        db.prepare(
          'INSERT OR IGNORE INTO subtasks (id, task_id, title, completed, position, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(subtask.id, task.id, subtask.title, subtask.completed ? 1 : 0, index + 1, task.createdAt)
      })
      task.prompts.forEach((prompt, index) => {
        db.prepare(
          `INSERT OR IGNORE INTO prompts (id, task_id, title, content, position, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).run(prompt.id, task.id, prompt.title, prompt.content, index + 1, prompt.createdAt, prompt.updatedAt)
      })
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
