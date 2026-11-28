import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS categories (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  color      TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  priority    TEXT NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
  status      TEXT NOT NULL CHECK (status IN
                ('not_started', 'prompt_provided', 'prompt_not_provided', 'completed', 'tested')),
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subtasks (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  completed  INTEGER NOT NULL DEFAULT 0,
  position   INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS prompts (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title      TEXT NOT NULL DEFAULT '',
  content    TEXT NOT NULL,
  position   INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(task_id, position);
CREATE INDEX IF NOT EXISTS idx_prompts_task ON prompts(task_id, position);
CREATE INDEX IF NOT EXISTS idx_tasks_category ON tasks(category_id);
`

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]
  return columns.some((item) => item.name === column)
}

/**
 * Early versions stored one prompt string on each task. Move any such text
 * into the prompts table, then drop the column. Runs once: afterwards the
 * column no longer exists.
 */
function migrateSinglePrompts(db: DatabaseSync): void {
  db.exec('BEGIN IMMEDIATE')
  try {
    db.exec(`
      INSERT INTO prompts (id, task_id, title, content, position, created_at, updated_at)
      SELECT lower(hex(randomblob(16))), id, '', prompt, 1, created_at, updated_at
      FROM tasks
      WHERE prompt <> ''
    `)
    db.exec('ALTER TABLE tasks DROP COLUMN prompt')
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

type Cache = { __taskManagerDb?: DatabaseSync }

/**
 * Returns the shared SQLite connection, opening and migrating it on first use.
 * The file defaults to ./data/tasks.db and can be moved with DB_PATH.
 */
export function getDb(): DatabaseSync {
  const cache = globalThis as typeof globalThis & Cache
  if (!cache.__taskManagerDb) {
    const file = process.env.DB_PATH ?? path.resolve(process.cwd(), 'data', 'tasks.db')
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const db = new DatabaseSync(file)
    db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
    const hasLegacyPromptColumn = hasColumn(db, 'tasks', 'prompt')
    db.exec(SCHEMA)
    if (hasLegacyPromptColumn) migrateSinglePrompts(db)
    cache.__taskManagerDb = db
  }
  return cache.__taskManagerDb
}
