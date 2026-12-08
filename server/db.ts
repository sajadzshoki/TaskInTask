import { createClient, type Client } from '@libsql/client/web'

/**
 * Turso (libSQL) connection. The client talks to the database over HTTPS, so
 * it works in Vercel Functions, where local files would not persist.
 * Credentials come from environment variables:
 *   TURSO_DATABASE_URL  e.g. libsql://<database>-<org>.turso.io
 *   TURSO_AUTH_TOKEN    database token from the Turso dashboard or CLI
 */
const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS categories (
     id         TEXT PRIMARY KEY,
     name       TEXT NOT NULL,
     color      TEXT NOT NULL,
     position   INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS tasks (
     id          TEXT PRIMARY KEY,
     title       TEXT NOT NULL,
     description TEXT NOT NULL DEFAULT '',
     priority    TEXT NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
     status      TEXT NOT NULL CHECK (status IN
                   ('not_started', 'prompt_provided', 'prompt_not_provided', 'completed', 'tested')),
     category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
     scheduled_at TEXT NOT NULL DEFAULT '',
     favorite    INTEGER NOT NULL DEFAULT 0,
     created_at  TEXT NOT NULL,
     updated_at  TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS subtasks (
     id         TEXT PRIMARY KEY,
     task_id    TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
     title      TEXT NOT NULL,
     completed  INTEGER NOT NULL DEFAULT 0,
     position   INTEGER NOT NULL,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS prompts (
     id         TEXT PRIMARY KEY,
     task_id    TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
     title      TEXT NOT NULL DEFAULT '',
     content    TEXT NOT NULL,
     executed   INTEGER NOT NULL DEFAULT 0,
     position   INTEGER NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(task_id, position)',
  'CREATE INDEX IF NOT EXISTS idx_prompts_task ON prompts(task_id, position)',
  'CREATE INDEX IF NOT EXISTS idx_tasks_category ON tasks(category_id)',
]

let client: Client | undefined
let schemaReady: Promise<void> | undefined

/** Returns the shared client. Reused across requests while the function instance is warm. */
export function getDb(): Client {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL
    if (!url) throw new Error('TURSO_DATABASE_URL is not set')
    client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN })
  }
  return client
}

/**
 * Adds columns that older databases do not have yet. CREATE TABLE IF NOT EXISTS
 * does not change existing tables, so each column is checked and added once.
 * Resolves to true when the column was added by this call.
 */
async function addColumnIfMissing(
  db: Client,
  table: 'categories' | 'prompts' | 'tasks',
  column: string,
  definition: string,
): Promise<boolean> {
  const info = await db.execute(`PRAGMA table_info(${table})`)
  if (info.rows.some((row) => String(row.name) === column)) return false
  try {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
    return true
  } catch (error) {
    // Another cold start may have added it between the check and this statement.
    if (!/duplicate column/i.test(String(error))) throw error
    return false
  }
}

async function migrate(db: Client): Promise<void> {
  // Existing categories get position 0 and keep their creation order until they are first reordered.
  await addColumnIfMissing(db, 'categories', 'position', 'INTEGER NOT NULL DEFAULT 0')
  await addColumnIfMissing(db, 'prompts', 'executed', 'INTEGER NOT NULL DEFAULT 0')
  await addColumnIfMissing(db, 'tasks', 'scheduled_at', "TEXT NOT NULL DEFAULT ''")
  await addColumnIfMissing(db, 'tasks', 'favorite', 'INTEGER NOT NULL DEFAULT 0')
  // Tasks that predate scheduled_at use their creation time. Runs every time; it is a no-op once filled.
  await db.execute("UPDATE tasks SET scheduled_at = created_at WHERE scheduled_at = ''")
}

/**
 * Creates the tables on first use. Every statement is idempotent, so running
 * this on each cold start is safe. A failure clears the cache so the next
 * request retries.
 */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    const db = getDb()
    schemaReady = db
      .batch(SCHEMA, 'write')
      .then(() => migrate(db))
      .then(() => undefined)
      .catch((error: unknown) => {
        schemaReady = undefined
        throw error
      })
  }
  return schemaReady
}
