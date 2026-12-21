import { createClient, type Client } from '@libsql/client/web'
import { randomUUID } from 'node:crypto'
import { hashPassword } from './password.js'

/**
 * Turso (libSQL) connection. Remote URLs talk over HTTPS, so they work in
 * Vercel Functions. When DEV=true (local only), a SQLite file is used instead
 * so production Turso credentials stay untouched.
 *   DEV                 true/1 → file:local.db (never set on Vercel)
 *   TURSO_DATABASE_URL  e.g. libsql://<database>-<org>.turso.io
 *   TURSO_AUTH_TOKEN    database token from the Turso dashboard or CLI
 */
const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
     id            TEXT PRIMARY KEY,
     phone         TEXT NOT NULL UNIQUE,
     name          TEXT NOT NULL,
     password_hash TEXT NOT NULL,
     created_at    TEXT NOT NULL,
     updated_at    TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS password_reset_otps (
     phone      TEXT PRIMARY KEY,
     code_hash  TEXT NOT NULL,
     expires_at TEXT NOT NULL,
     attempts   INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS categories (
     id         TEXT PRIMARY KEY,
     user_id    TEXT NOT NULL DEFAULT '',
     name       TEXT NOT NULL,
     color      TEXT NOT NULL,
     position   INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS tasks (
     id          TEXT PRIMARY KEY,
     user_id     TEXT NOT NULL DEFAULT '',
     title       TEXT NOT NULL,
     description TEXT NOT NULL DEFAULT '',
     priority    TEXT NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
     status      TEXT NOT NULL CHECK (status IN
                   ('not_started', 'prompt_provided', 'prompt_not_provided', 'completed', 'tested', 'backlog')),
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
  `CREATE TABLE IF NOT EXISTS marketing_apps (
     id         TEXT PRIMARY KEY,
     user_id    TEXT NOT NULL DEFAULT '',
     name       TEXT NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS marketing_contacts (
     id            TEXT PRIMARY KEY,
     user_id       TEXT NOT NULL DEFAULT '',
     purpose       TEXT NOT NULL CHECK (purpose IN ('app_promo', 'lead_hunt')),
     phone         TEXT NOT NULL DEFAULT '',
     name          TEXT NOT NULL DEFAULT '',
     business_name TEXT NOT NULL DEFAULT '',
     instagram     TEXT NOT NULL DEFAULT '',
     notes         TEXT NOT NULL DEFAULT '',
     reception     TEXT NOT NULL DEFAULT '' CHECK (reception IN ('', 'low', 'medium', 'high')),
     created_at    TEXT NOT NULL,
     updated_at    TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS marketing_contact_apps (
     contact_id TEXT NOT NULL REFERENCES marketing_contacts(id) ON DELETE CASCADE,
     app_id     TEXT NOT NULL REFERENCES marketing_apps(id) ON DELETE CASCADE,
     PRIMARY KEY (contact_id, app_id)
   )`,
  `CREATE TABLE IF NOT EXISTS marketing_contact_channels (
     contact_id TEXT NOT NULL REFERENCES marketing_contacts(id) ON DELETE CASCADE,
     channel    TEXT NOT NULL CHECK (channel IN
                  ('instagram', 'telegram', 'whatsapp', 'bale', 'eita', 'sms')),
     PRIMARY KEY (contact_id, channel)
   )`,
  'CREATE INDEX IF NOT EXISTS idx_marketing_contacts_purpose ON marketing_contacts(purpose)',
  'CREATE INDEX IF NOT EXISTS idx_marketing_contacts_reception ON marketing_contacts(reception)',
  'CREATE INDEX IF NOT EXISTS idx_marketing_contact_apps_app ON marketing_contact_apps(app_id)',
  'CREATE INDEX IF NOT EXISTS idx_marketing_contact_channels_channel ON marketing_contact_channels(channel)',
  // Projects live in new tables only. Existing task, subtask, prompt and category tables are not altered.
  `CREATE TABLE IF NOT EXISTS projects (
     id            TEXT PRIMARY KEY,
     user_id       TEXT NOT NULL DEFAULT '',
     name          TEXT NOT NULL,
     description   TEXT NOT NULL DEFAULT '',
     agents        TEXT NOT NULL DEFAULT '[]',
     version_label TEXT NOT NULL DEFAULT '',
     tech_stack    TEXT NOT NULL DEFAULT '',
     local_path    TEXT NOT NULL DEFAULT '',
     env_notes     TEXT NOT NULL DEFAULT '',
     notes         TEXT NOT NULL DEFAULT '',
     client_name   TEXT NOT NULL DEFAULT '',
     started_on    TEXT NOT NULL DEFAULT '',
     delivered_on  TEXT NOT NULL DEFAULT '',
     status        TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN
                     ('not_started', 'in_progress', 'completed', 'delivered')),
     created_at    TEXT NOT NULL,
     updated_at    TEXT NOT NULL
   )`,
  // category_id has no foreign key, so deleting a category cannot cascade into other data.
  // The link rows are removed explicitly when a category is deleted.
  `CREATE TABLE IF NOT EXISTS project_categories (
     project_id  TEXT NOT NULL,
     category_id TEXT NOT NULL,
     position    INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (project_id, category_id)
   )`,
  `CREATE TABLE IF NOT EXISTS project_links (
     id         TEXT PRIMARY KEY,
     project_id TEXT NOT NULL,
     title      TEXT NOT NULL DEFAULT '',
     url        TEXT NOT NULL,
     position   INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS project_covers (
     project_id TEXT PRIMARY KEY,
     data       TEXT NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id, updated_at)',
  'CREATE INDEX IF NOT EXISTS idx_project_categories_category ON project_categories(category_id)',
  'CREATE INDEX IF NOT EXISTS idx_project_links_project ON project_links(project_id, position)',
  // Choices and documents are new tables. Existing task, project and category tables are not altered.
  // category_id has no foreign key, so deleting a category cannot cascade into other data.
  `CREATE TABLE IF NOT EXISTS project_choices (
     category_id TEXT PRIMARY KEY,
     project_id  TEXT NOT NULL,
     user_id     TEXT NOT NULL,
     reason      TEXT NOT NULL DEFAULT '',
     updated_at  TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS documents (
     id            TEXT PRIMARY KEY,
     user_id       TEXT NOT NULL,
     title         TEXT NOT NULL,
     original_name TEXT NOT NULL,
     mime_type     TEXT NOT NULL DEFAULT '',
     size_bytes    INTEGER NOT NULL,
     created_at    TEXT NOT NULL,
     updated_at    TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS document_files (
     document_id TEXT PRIMARY KEY,
     data        TEXT NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS idx_project_choices_user ON project_choices(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_project_choices_project ON project_choices(project_id)',
  'CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(user_id, updated_at)',
]

/** Indexes that need user_id — created after migrate adds the column on older DBs. */
const USER_SCOPED_INDEXES: string[] = [
  'CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id, position)',
  'CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id, updated_at)',
  'CREATE INDEX IF NOT EXISTS idx_marketing_apps_user ON marketing_apps(user_id, name)',
  'CREATE INDEX IF NOT EXISTS idx_marketing_contacts_user ON marketing_contacts(user_id, updated_at)',
]

/** Existing personal data is assigned to this owner on first multi-user migration. */
export const OWNER_PHONE = '09109069118'
export const OWNER_NAME = 'سجاد'
export const OWNER_PASSWORD = 'sajad@2001'

const LOCAL_DB_URL = 'file:local.db'

let client: Client | undefined
let schemaReady: Promise<void> | undefined

function isDevMode(): boolean {
  const value = (process.env.DEV ?? '').trim().toLowerCase()
  return value === '1' || value === 'true' || value === 'yes'
}

/** Builds the client. Node file client is loaded only in DEV so Vercel stays on the web client. */
async function createDbClient(): Promise<Client> {
  if (isDevMode()) {
    const { createClient: createNodeClient } = await import('@libsql/client')
    return createNodeClient({ url: LOCAL_DB_URL }) as Client
  }
  const url = process.env.TURSO_DATABASE_URL
  if (!url) throw new Error('TURSO_DATABASE_URL is not set')
  if (url.startsWith('file:')) {
    throw new Error('file: database URLs require DEV=true; unset DEV uses Turso only')
  }
  return createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN })
}

/** Returns the shared client. Reused across requests while the function instance is warm. */
export function getDb(): Client {
  if (!client) throw new Error('Database not initialized; call ensureSchema() first')
  return client
}

/**
 * Adds columns that older databases do not have yet. CREATE TABLE IF NOT EXISTS
 * does not change existing tables, so each column is checked and added once.
 * Resolves to true when the column was added by this call.
 */
async function addColumnIfMissing(
  db: Client,
  table: string,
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

async function ensureOwnerUser(db: Client): Promise<string> {
  const existing = await db.execute({
    sql: 'SELECT id FROM users WHERE phone = ? LIMIT 1',
    args: [OWNER_PHONE],
  })
  const found = existing.rows[0] as { id?: string } | undefined
  if (found?.id) return String(found.id)

  const id = randomUUID()
  const stamp = new Date().toISOString()
  const passwordHash = await hashPassword(OWNER_PASSWORD)
  await db.execute({
    sql: `INSERT INTO users (id, phone, name, password_hash, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [id, OWNER_PHONE, OWNER_NAME, passwordHash, stamp, stamp],
  })
  return id
}

async function backfillUserId(db: Client, table: string, ownerId: string): Promise<void> {
  await db.execute({
    sql: `UPDATE ${table} SET user_id = ? WHERE user_id IS NULL OR user_id = ''`,
    args: [ownerId],
  })
}

/**
 * Older databases reject the backlog status because their CHECK constraint
 * predates it. SQLite cannot alter a CHECK constraint, so the tasks table is
 * rebuilt with the same columns and rows. Child tables keep their rows.
 */
async function allowBacklogStatus(db: Client): Promise<void> {
  const table = await db.execute("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'tasks'")
  const sql = String(table.rows[0]?.sql ?? '')
  if (sql === '' || sql.includes("'backlog'")) return

  const columns = (await db.execute('PRAGMA table_info(tasks)')).rows.map((row) => String(row.name))
  const columnList = columns.map((name) => `"${name}"`).join(', ')
  const indexes = (
    await db.execute(
      "SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'tasks' AND sql IS NOT NULL",
    )
  ).rows.map((row) => String(row.sql))

  const createSql = sql
    .replace(/^CREATE TABLE\s+(IF NOT EXISTS\s+)?("?tasks"?)/i, 'CREATE TABLE tasks_status_new')
    .replace(
      /('not_started',\s*'prompt_provided',\s*'prompt_not_provided',\s*'completed',\s*'tested')/,
      "$1, 'backlog'",
    )
  if (!createSql.includes("'backlog'") || !createSql.startsWith('CREATE TABLE tasks_status_new')) {
    throw new Error('Could not update the tasks status constraint')
  }

  // Dropping the old table would cascade-delete subtasks and prompts while foreign keys are on.
  await db.execute('PRAGMA foreign_keys = OFF')
  try {
    await db.batch(
      [
        createSql,
        `INSERT INTO tasks_status_new (${columnList}) SELECT ${columnList} FROM tasks`,
        'DROP TABLE tasks',
        'ALTER TABLE tasks_status_new RENAME TO tasks',
        ...indexes,
      ],
      'write',
    )
  } finally {
    await db.execute('PRAGMA foreign_keys = ON')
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

  await addColumnIfMissing(db, 'categories', 'user_id', "TEXT NOT NULL DEFAULT ''")
  await addColumnIfMissing(db, 'tasks', 'user_id', "TEXT NOT NULL DEFAULT ''")
  await addColumnIfMissing(db, 'marketing_apps', 'user_id', "TEXT NOT NULL DEFAULT ''")
  await addColumnIfMissing(db, 'marketing_contacts', 'user_id', "TEXT NOT NULL DEFAULT ''")

  const ownerId = await ensureOwnerUser(db)
  await backfillUserId(db, 'categories', ownerId)
  await backfillUserId(db, 'tasks', ownerId)
  await backfillUserId(db, 'marketing_apps', ownerId)
  await backfillUserId(db, 'marketing_contacts', ownerId)

  await allowBacklogStatus(db)

  await db.batch(USER_SCOPED_INDEXES, 'write')
}

/**
 * Creates the tables on first use. Every statement is idempotent, so running
 * this on each cold start is safe. A failure clears the cache so the next
 * request retries.
 */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = createDbClient()
      .then(async (db) => {
        client = db
        await db.batch(SCHEMA, 'write')
        await migrate(db)
      })
      .catch((error: unknown) => {
        client = undefined
        schemaReady = undefined
        throw error
      })
  }
  return schemaReady
}
