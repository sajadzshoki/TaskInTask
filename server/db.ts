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
  prompt      TEXT NOT NULL DEFAULT '',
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

CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(task_id, position);
CREATE INDEX IF NOT EXISTS idx_tasks_category ON tasks(category_id);
`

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
    db.exec(SCHEMA)
    cache.__taskManagerDb = db
  }
  return cache.__taskManagerDb
}
