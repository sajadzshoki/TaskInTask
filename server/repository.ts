import { randomUUID } from 'node:crypto'
import type { InArgs, InStatement, InValue, ResultSet } from '@libsql/client/web'

/** A statement with its arguments, always in object form. */
type SqlStatement = { sql: string; args: InArgs }
import {
  DONE_STATUSES,
  TASK_PAGE_SIZE,
  TASK_STATUSES,
  type AppState,
  type Category,
  type Priority,
  type Prompt,
  type Subtask,
  type Task,
  type TaskDraft,
  type TaskFilters,
  type TaskPage,
  type TaskStatus,
  type WorkspaceState,
  type WorkspaceStats,
} from '../shared/model.js'
import { ensureSchema, getDb } from './db.js'
import { ApiError } from './errors.js'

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
  scheduled_at: string
  favorite: number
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
  executed: number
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

export type TaskPatch = Partial<TaskDraft> & { favorite?: boolean }

export interface SubtaskPatch {
  title?: string
  completed?: boolean
}

export interface PromptInput {
  title: string
  content: string
}

export interface PromptPatch extends Partial<PromptInput> {
  executed?: boolean
}

/** Full records (with ids and timestamps) used for the one-time local import. */
export interface ImportPayload {
  categories: Category[]
  tasks: Task[]
}

const now = () => new Date().toISOString()

/** Opens the database and makes sure the schema exists. Every query goes through here. */
async function database() {
  await ensureSchema()
  return getDb()
}

async function rows<T>(sql: string, args: InArgs = []): Promise<T[]> {
  const db = await database()
  const result = await db.execute({ sql, args })
  return result.rows as unknown as T[]
}

async function firstRow<T>(sql: string, args: InArgs = []): Promise<T | undefined> {
  return (await rows<T>(sql, args))[0]
}

/** Runs one write statement and reports how many rows it changed. */
async function change(sql: string, args: InArgs = []): Promise<number> {
  const db = await database()
  const result = await db.execute({ sql, args })
  return result.rowsAffected
}

/**
 * Runs several statements in one transaction. Turso does not guarantee foreign
 * key enforcement, so related rows are deleted explicitly, child rows first.
 */
async function transaction(statements: InStatement[]): Promise<ResultSet[]> {
  const db = await database()
  return db.batch(statements, 'write')
}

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
  return { id: row.id, title: row.title, completed: Number(row.completed) === 1 }
}

function toPrompt(row: PromptRow): Prompt {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    executed: Number(row.executed) === 1,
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
    scheduledAt: row.scheduled_at,
    favorite: Number(row.favorite) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    subtasks,
    prompts,
  }
}

function notFound(): ApiError {
  return new ApiError(404, 'not_found')
}

async function categoryExists(userId: string, categoryId: string): Promise<boolean> {
  return (
    (await firstRow('SELECT 1 AS found FROM categories WHERE id = ? AND user_id = ?', [
      categoryId,
      userId,
    ])) !== undefined
  )
}

async function assertCategoryExists(userId: string, categoryId: string | null): Promise<void> {
  if (categoryId !== null && !(await categoryExists(userId, categoryId))) {
    throw new ApiError(400, 'unknown_category')
  }
}

/**
 * Builds an UPDATE for the defined fields only. Keys are column names.
 * Returns null when there is nothing to change.
 */
function updateStatement(
  table: 'categories' | 'tasks' | 'subtasks' | 'prompts',
  id: string,
  changes: Record<string, string | number | null | undefined>,
  userId?: string,
): SqlStatement | null {
  const entries = Object.entries(changes).filter(
    (entry): entry is [string, string | number | null] => entry[1] !== undefined,
  )
  if (entries.length === 0) return null
  const assignments = entries.map(([column]) => `${column} = ?`).join(', ')
  const scoped = userId !== undefined && (table === 'categories' || table === 'tasks')
  return {
    sql: `UPDATE ${table} SET ${assignments} WHERE id = ?${scoped ? ' AND user_id = ?' : ''}`,
    args: [...entries.map(([, value]) => value), id, ...(scoped ? [userId] : [])],
  }
}

/** Loads tasks with their subtasks and prompts: all tasks (newest first) or a single one. */
/** A SQL condition with its arguments. */
interface Clause {
  sql: string
  args: InValue[]
}

/** Escapes the LIKE wildcards so a search for "100%" matches literally. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

/** Builds the WHERE condition for the task filters. Dates compare as ISO instants. */
function taskClauses(userId: string, filters: TaskFilters): Clause {
  const clauses: string[] = ['user_id = ?']
  const args: InValue[] = [userId]
  if (filters.categoryId !== null) {
    clauses.push('category_id = ?')
    args.push(filters.categoryId)
  }
  if (filters.status !== null) {
    clauses.push('status = ?')
    args.push(filters.status)
  }
  if (filters.from !== '') {
    clauses.push('scheduled_at >= ?')
    args.push(filters.from)
  }
  if (filters.before !== '') {
    clauses.push('scheduled_at < ?')
    args.push(filters.before)
  }
  if (filters.query !== '') {
    const pattern = `%${escapeLike(filters.query)}%`
    clauses.push(
      `(title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM subtasks s WHERE s.task_id = tasks.id AND s.title LIKE ? ESCAPE '\\'))`,
    )
    args.push(pattern, pattern, pattern)
  }
  return { sql: clauses.join(' AND '), args }
}

/**
 * Turns task rows into tasks with their subtasks and prompts. `children`
 * selects the child rows, so a page loads only its own subtasks and prompts.
 */
async function hydrateTasks(taskRows: TaskRow[], children: Clause): Promise<Task[]> {
  if (taskRows.length === 0) return []

  const db = await database()
  const [subtaskResult, promptResult] = await db.batch(
    [
      {
        sql: `SELECT * FROM subtasks WHERE ${children.sql} ORDER BY position ASC, rowid ASC`,
        args: children.args,
      },
      {
        // Newest first: each new prompt gets the next position.
        sql: `SELECT * FROM prompts WHERE ${children.sql} ORDER BY position DESC, rowid DESC`,
        args: children.args,
      },
    ],
    'read',
  )

  const subtasksByTask = new Map<string, Subtask[]>()
  for (const row of subtaskResult.rows as unknown as SubtaskRow[]) {
    const list = subtasksByTask.get(row.task_id) ?? []
    list.push(toSubtask(row))
    subtasksByTask.set(row.task_id, list)
  }

  const promptsByTask = new Map<string, Prompt[]>()
  for (const row of promptResult.rows as unknown as PromptRow[]) {
    const list = promptsByTask.get(row.task_id) ?? []
    list.push(toPrompt(row))
    promptsByTask.set(row.task_id, list)
  }

  return taskRows.map((row) =>
    toTask(row, subtasksByTask.get(row.id) ?? [], promptsByTask.get(row.id) ?? []),
  )
}

/** Condition for child rows of the given task ids. */
function idsClause(column: string, ids: string[]): Clause {
  if (ids.length === 0) return { sql: '1 = 0', args: [] }
  return { sql: `${column} IN (${ids.map(() => '?').join(', ')})`, args: ids }
}

/** One page of tasks, favourites first, then most recently updated. */
export async function listTasks(
  userId: string,
  filters: TaskFilters,
  page: number,
): Promise<TaskPage> {
  const db = await database()
  const clause = taskClauses(userId, filters)
  const [countResult, rowResult] = await db.batch(
    [
      { sql: `SELECT COUNT(*) AS total FROM tasks WHERE ${clause.sql}`, args: clause.args },
      {
        sql: `SELECT * FROM tasks WHERE ${clause.sql}
              ORDER BY favorite DESC, updated_at DESC, rowid DESC
              LIMIT ? OFFSET ?`,
        args: [...clause.args, TASK_PAGE_SIZE, (page - 1) * TASK_PAGE_SIZE],
      },
    ],
    'read',
  )

  const taskRows = rowResult.rows as unknown as TaskRow[]
  const items = await hydrateTasks(taskRows, idsClause('task_id', taskRows.map((row) => row.id)))
  return { items, total: Number(countResult.rows[0]?.total ?? 0), page }
}

async function fetchTask(userId: string, taskId: string): Promise<Task | undefined> {
  const db = await database()
  const result = await db.execute({
    sql: 'SELECT * FROM tasks WHERE id = ? AND user_id = ?',
    args: [taskId, userId],
  })
  const taskRows = result.rows as unknown as TaskRow[]
  return (await hydrateTasks(taskRows, idsClause('task_id', taskRows.map((row) => row.id))))[0]
}

async function getTaskOrThrow(userId: string, taskId: string): Promise<Task> {
  const task = await fetchTask(userId, taskId)
  if (!task) throw notFound()
  return task
}

/** Sets a task's updated_at. Used as a statement inside a transaction. */
function touchStatement(userId: string, taskId: string): SqlStatement {
  return {
    sql: 'UPDATE tasks SET updated_at = ? WHERE id = ? AND user_id = ?',
    args: [now(), taskId, userId],
  }
}

async function parentTaskId(table: 'subtasks' | 'prompts', id: string): Promise<string> {
  const row = await firstRow<{ task_id: string }>(`SELECT task_id FROM ${table} WHERE id = ?`, [id])
  if (!row) throw notFound()
  return row.task_id
}

async function listCategories(userId: string): Promise<Category[]> {
  const result = await rows<CategoryRow>(
    'SELECT * FROM categories WHERE user_id = ? ORDER BY position ASC, created_at ASC, rowid ASC',
    [userId],
  )
  return result.map(toCategory)
}

/** Categories and counts across all tasks. The task list itself is loaded page by page. */
export async function getWorkspaceState(userId: string): Promise<WorkspaceState> {
  const db = await database()
  const result = await db.execute({
    sql: `SELECT t.status AS status, t.category_id AS category_id,
            (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS sub_total,
            (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.completed = 1) AS sub_done
     FROM tasks t
     WHERE t.user_id = ?`,
    args: [userId],
  })

  const byStatus = Object.fromEntries(TASK_STATUSES.map((status) => [status, 0])) as Record<
    TaskStatus,
    number
  >
  const byCategory: Record<string, number> = {}
  let completed = 0
  let total = 0
  // Same rule as the task card: subtasks when there are any, otherwise the task's own status.
  for (const row of result.rows as unknown as {
    status: TaskStatus
    category_id: string | null
    sub_total: number
    sub_done: number
  }[]) {
    byStatus[row.status] += 1
    if (row.category_id !== null) {
      byCategory[row.category_id] = (byCategory[row.category_id] ?? 0) + 1
    }
    const subtaskTotal = Number(row.sub_total)
    if (subtaskTotal === 0) {
      total += 1
      if (DONE_STATUSES.includes(row.status)) completed += 1
    } else {
      total += subtaskTotal
      completed += Number(row.sub_done)
    }
  }

  const stats: WorkspaceStats = {
    total: result.rows.length,
    byCategory,
    byStatus,
    progress: {
      completed,
      total,
      percent: total === 0 ? 0 : Math.round((completed / total) * 100),
    },
  }
  return { categories: await listCategories(userId), stats }
}

/**
 * Full records for export: all categories and tasks, or only one category
 * and its tasks. Same shape as the import file, so it can be imported again.
 */
export async function exportData(userId: string, categoryId: string | null): Promise<AppState> {
  if (categoryId !== null && !(await categoryExists(userId, categoryId))) throw notFound()
  const allCategories = await listCategories(userId)
  const categories =
    categoryId === null ? allCategories : allCategories.filter((item) => item.id === categoryId)

  const clause = taskClauses(userId, {
    categoryId,
    status: null,
    from: '',
    before: '',
    query: '',
  })
  const db = await database()
  const result = await db.execute({
    sql: `SELECT * FROM tasks WHERE ${clause.sql} ORDER BY created_at ASC, rowid ASC`,
    args: clause.args,
  })
  const tasks = await hydrateTasks(result.rows as unknown as TaskRow[], {
    sql: `task_id IN (SELECT id FROM tasks WHERE ${clause.sql})`,
    args: clause.args,
  })
  return { categories, tasks }
}

// ----- Categories -----

export async function createCategory(userId: string, input: CategoryInput): Promise<Category> {
  const timestamp = now()
  const category: Category = {
    id: randomUUID(),
    name: input.name,
    color: input.color,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  // New categories go to the end of the saved order.
  await change(
    `INSERT INTO categories (id, user_id, name, color, position, created_at, updated_at)
     VALUES (?, ?, ?, ?,
       (SELECT COALESCE(MAX(position), 0) + 1 FROM categories WHERE user_id = ?), ?, ?)`,
    [category.id, userId, category.name, category.color, userId, timestamp, timestamp],
  )
  return category
}

/** Saves the order of the categories. `ids` lists every category in the new order. */
export async function reorderCategories(userId: string, ids: string[]): Promise<Category[]> {
  if (ids.length > 0) {
    const owned = await rows<{ id: string }>(
      `SELECT id FROM categories WHERE user_id = ? AND id IN (${ids.map(() => '?').join(', ')})`,
      [userId, ...ids],
    )
    if (owned.length !== ids.length) throw notFound()
    await transaction(
      ids.map((id, index) => ({
        sql: 'UPDATE categories SET position = ? WHERE id = ? AND user_id = ?',
        args: [index + 1, id, userId],
      })),
    )
  }
  return listCategories(userId)
}

export async function updateCategory(
  userId: string,
  id: string,
  patch: CategoryPatch,
): Promise<Category> {
  const statement = updateStatement(
    'categories',
    id,
    {
      name: patch.name,
      color: patch.color,
      updated_at: now(),
    },
    userId,
  )
  if (statement && (await change(statement.sql, statement.args)) === 0) throw notFound()
  const row = await firstRow<CategoryRow>(
    'SELECT * FROM categories WHERE id = ? AND user_id = ?',
    [id, userId],
  )
  if (!row) throw notFound()
  return toCategory(row)
}

/** Deleting a category keeps its tasks: they become uncategorised. */
export async function deleteCategory(userId: string, id: string): Promise<void> {
  if (!(await categoryExists(userId, id))) throw notFound()
  await transaction([
    {
      sql: 'UPDATE tasks SET category_id = NULL WHERE category_id = ? AND user_id = ?',
      args: [id, userId],
    },
    { sql: 'DELETE FROM project_categories WHERE category_id = ?', args: [id] },
    { sql: 'DELETE FROM project_choices WHERE category_id = ? AND user_id = ?', args: [id, userId] },
    { sql: 'DELETE FROM categories WHERE id = ? AND user_id = ?', args: [id, userId] },
  ])
}

// ----- Tasks -----

export async function createTask(userId: string, input: TaskInput): Promise<Task> {
  await assertCategoryExists(userId, input.categoryId)
  const timestamp = now()
  const task: Task = {
    id: randomUUID(),
    title: input.title,
    description: input.description,
    priority: input.priority,
    status: input.status,
    categoryId: input.categoryId,
    scheduledAt: input.scheduledAt,
    favorite: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    subtasks: [],
    prompts: [],
  }
  await change(
    `INSERT INTO tasks (id, user_id, title, description, priority, status, category_id, scheduled_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      task.id,
      userId,
      task.title,
      task.description,
      task.priority,
      task.status,
      task.categoryId,
      task.scheduledAt,
      timestamp,
      timestamp,
    ],
  )
  return task
}

export async function updateTask(userId: string, id: string, patch: TaskPatch): Promise<Task> {
  if (patch.categoryId !== undefined) await assertCategoryExists(userId, patch.categoryId)
  const statement = updateStatement(
    'tasks',
    id,
    {
      title: patch.title,
      description: patch.description,
      priority: patch.priority,
      status: patch.status,
      category_id: patch.categoryId,
      scheduled_at: patch.scheduledAt,
      favorite: patch.favorite === undefined ? undefined : patch.favorite ? 1 : 0,
      updated_at: now(),
    },
    userId,
  )
  if (statement && (await change(statement.sql, statement.args)) === 0) throw notFound()
  return getTaskOrThrow(userId, id)
}

/** Deletes the task with its subtasks and prompts. */
export async function deleteTask(userId: string, id: string): Promise<void> {
  if (!(await fetchTask(userId, id))) throw notFound()
  const [, , deleted] = await transaction([
    { sql: 'DELETE FROM prompts WHERE task_id = ?', args: [id] },
    { sql: 'DELETE FROM subtasks WHERE task_id = ?', args: [id] },
    { sql: 'DELETE FROM tasks WHERE id = ? AND user_id = ?', args: [id, userId] },
  ])
  if (deleted.rowsAffected === 0) throw notFound()
}

// ----- Subtasks -----

export async function createSubtask(userId: string, taskId: string, title: string): Promise<Task> {
  await getTaskOrThrow(userId, taskId)
  await transaction([
    {
      sql: `INSERT INTO subtasks (id, task_id, title, completed, position, created_at)
            VALUES (?, ?, ?, 0,
              (SELECT COALESCE(MAX(position), 0) + 1 FROM subtasks WHERE task_id = ?), ?)`,
      args: [randomUUID(), taskId, title, taskId, now()],
    },
    touchStatement(userId, taskId),
  ])
  return getTaskOrThrow(userId, taskId)
}

/** Returns the parent task so the client can refresh it in one step. */
export async function updateSubtask(
  userId: string,
  id: string,
  patch: SubtaskPatch,
): Promise<Task> {
  const taskId = await parentTaskId('subtasks', id)
  await getTaskOrThrow(userId, taskId)
  const statement = updateStatement('subtasks', id, {
    title: patch.title,
    completed: patch.completed === undefined ? undefined : patch.completed ? 1 : 0,
  })
  await transaction([...(statement ? [statement] : []), touchStatement(userId, taskId)])
  return getTaskOrThrow(userId, taskId)
}

export async function deleteSubtask(userId: string, id: string): Promise<Task> {
  const taskId = await parentTaskId('subtasks', id)
  await getTaskOrThrow(userId, taskId)
  await transaction([
    { sql: 'DELETE FROM subtasks WHERE id = ?', args: [id] },
    touchStatement(userId, taskId),
  ])
  return getTaskOrThrow(userId, taskId)
}

// ----- Prompts -----

export async function createPrompt(
  userId: string,
  taskId: string,
  input: PromptInput,
): Promise<Task> {
  await getTaskOrThrow(userId, taskId)
  const timestamp = now()
  await transaction([
    {
      sql: `INSERT INTO prompts (id, task_id, title, content, position, created_at, updated_at)
            VALUES (?, ?, ?, ?,
              (SELECT COALESCE(MAX(position), 0) + 1 FROM prompts WHERE task_id = ?), ?, ?)`,
      args: [randomUUID(), taskId, input.title, input.content, taskId, timestamp, timestamp],
    },
    touchStatement(userId, taskId),
  ])
  return getTaskOrThrow(userId, taskId)
}

export async function updatePrompt(
  userId: string,
  id: string,
  patch: PromptPatch,
): Promise<Task> {
  const taskId = await parentTaskId('prompts', id)
  await getTaskOrThrow(userId, taskId)
  const statement = updateStatement('prompts', id, {
    title: patch.title,
    content: patch.content,
    executed: patch.executed === undefined ? undefined : patch.executed ? 1 : 0,
    updated_at: now(),
  })
  await transaction([...(statement ? [statement] : []), touchStatement(userId, taskId)])
  return getTaskOrThrow(userId, taskId)
}

export async function deletePrompt(userId: string, id: string): Promise<Task> {
  const taskId = await parentTaskId('prompts', id)
  await getTaskOrThrow(userId, taskId)
  await transaction([
    { sql: 'DELETE FROM prompts WHERE id = ?', args: [id] },
    touchStatement(userId, taskId),
  ])
  return getTaskOrThrow(userId, taskId)
}

// ----- Import -----

/**
 * Merges records into the database in one transaction. Existing rows are kept
 * untouched (INSERT OR IGNORE), so importing the same data twice is harmless.
 */
export async function importData(userId: string, payload: ImportPayload): Promise<void> {
  const knownCategories = new Set(
    (await rows<{ id: string }>('SELECT id FROM categories WHERE user_id = ?', [userId])).map(
      (row) => row.id,
    ),
  )
  for (const category of payload.categories) knownCategories.add(category.id)

  const statements: InStatement[] = []
  for (const category of payload.categories) {
    statements.push({
      sql: 'INSERT OR IGNORE INTO categories (id, user_id, name, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      args: [
        category.id,
        userId,
        category.name,
        category.color,
        category.createdAt,
        category.updatedAt,
      ],
    })
  }
  for (const task of payload.tasks) {
    const categoryId =
      task.categoryId !== null && knownCategories.has(task.categoryId) ? task.categoryId : null
    statements.push({
      sql: `INSERT OR IGNORE INTO tasks (id, user_id, title, description, priority, status, category_id, scheduled_at, favorite, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        task.id,
        userId,
        task.title,
        task.description,
        task.priority,
        task.status,
        categoryId,
        task.scheduledAt,
        task.favorite ? 1 : 0,
        task.createdAt,
        task.updatedAt,
      ],
    })
    task.subtasks.forEach((subtask, index) => {
      statements.push({
        sql: `INSERT OR IGNORE INTO subtasks (id, task_id, title, completed, position, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [subtask.id, task.id, subtask.title, subtask.completed ? 1 : 0, index + 1, task.createdAt],
      })
    })
    task.prompts.forEach((prompt, index) => {
      statements.push({
        sql: `INSERT OR IGNORE INTO prompts (id, task_id, title, content, executed, position, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          prompt.id,
          task.id,
          prompt.title,
          prompt.content,
          prompt.executed ? 1 : 0,
          index + 1,
          prompt.createdAt,
          prompt.updatedAt,
        ],
      })
    })
  }

  if (statements.length > 0) await transaction(statements)
}
