import { randomUUID } from 'node:crypto'
import type { InStatement } from '@libsql/client/web'
import type {
  Project,
  ProjectChoice,
  ProjectDraft,
  ProjectExportState,
  ProjectLink,
  ProjectStatus,
} from '../shared/projects.js'
import { ensureSchema, getDb } from './db.js'
import { ApiError } from './errors.js'

interface ProjectRow {
  id: string
  name: string
  description: string
  agents: string
  version_label: string
  tech_stack: string
  local_path: string
  env_notes: string
  notes: string
  client_name: string
  started_on: string
  delivered_on: string
  status: ProjectStatus
  created_at: string
  updated_at: string
  cover: string | null
}

export type ProjectPatch = Partial<ProjectDraft>

const now = () => new Date().toISOString()

async function database() {
  await ensureSchema()
  return getDb()
}

function notFound(): ApiError {
  return new ApiError(404, 'not_found')
}

function parseAgents(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string')
  } catch {
    return []
  }
}

async function hydrate(userId: string, projectRows: ProjectRow[]): Promise<Project[]> {
  if (projectRows.length === 0) return []
  const db = await database()
  const ids = projectRows.map((row) => row.id)
  const placeholders = ids.map(() => '?').join(', ')

  const [categoryResult, linkResult] = await db.batch(
    [
      {
        sql: `SELECT pc.project_id, pc.category_id
              FROM project_categories pc
              JOIN categories c ON c.id = pc.category_id AND c.user_id = ?
              WHERE pc.project_id IN (${placeholders})
              ORDER BY pc.position ASC, pc.category_id ASC`,
        args: [userId, ...ids],
      },
      {
        sql: `SELECT id, project_id, title, url
              FROM project_links
              WHERE project_id IN (${placeholders})
              ORDER BY position ASC, rowid ASC`,
        args: ids,
      },
    ],
    'read',
  )

  const categories = new Map<string, string[]>()
  for (const row of categoryResult.rows as unknown as { project_id: string; category_id: string }[]) {
    const list = categories.get(row.project_id) ?? []
    list.push(row.category_id)
    categories.set(row.project_id, list)
  }

  const links = new Map<string, ProjectLink[]>()
  for (const row of linkResult.rows as unknown as {
    id: string
    project_id: string
    title: string
    url: string
  }[]) {
    const list = links.get(row.project_id) ?? []
    list.push({ id: row.id, title: row.title, url: row.url })
    links.set(row.project_id, list)
  }

  return projectRows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    agents: parseAgents(row.agents),
    versionLabel: row.version_label,
    techStack: row.tech_stack,
    localPath: row.local_path,
    envNotes: row.env_notes,
    notes: row.notes,
    clientName: row.client_name,
    startedOn: row.started_on,
    deliveredOn: row.delivered_on,
    status: row.status,
    categoryIds: categories.get(row.id) ?? [],
    links: links.get(row.id) ?? [],
    cover: row.cover ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))
}

const PROJECT_SELECT = `SELECT p.*, cv.data AS cover
  FROM projects p
  LEFT JOIN project_covers cv ON cv.project_id = p.id`

export async function listProjects(userId: string, categoryId: string | null): Promise<Project[]> {
  const db = await database()
  const result = categoryId
    ? await db.execute({
        sql: `${PROJECT_SELECT}
              WHERE p.user_id = ?
                AND EXISTS (
                  SELECT 1 FROM project_categories pc
                  WHERE pc.project_id = p.id AND pc.category_id = ?
                )
              ORDER BY p.updated_at DESC, p.rowid DESC`,
        args: [userId, categoryId],
      })
    : await db.execute({
        sql: `${PROJECT_SELECT}
              WHERE p.user_id = ?
              ORDER BY p.updated_at DESC, p.rowid DESC`,
        args: [userId],
      })
  return hydrate(userId, result.rows as unknown as ProjectRow[])
}

async function fetchProject(userId: string, id: string): Promise<Project | undefined> {
  const db = await database()
  const result = await db.execute({
    sql: `${PROJECT_SELECT} WHERE p.id = ? AND p.user_id = ?`,
    args: [id, userId],
  })
  return (await hydrate(userId, result.rows as unknown as ProjectRow[]))[0]
}

export async function getProject(userId: string, id: string): Promise<Project> {
  const project = await fetchProject(userId, id)
  if (!project) throw notFound()
  return project
}

export async function exportProjects(userId: string): Promise<ProjectExportState> {
  return { projects: await listProjects(userId, null), choices: await listProjectChoices(userId) }
}

export async function listProjectChoices(userId: string): Promise<ProjectChoice[]> {
  const db = await database()
  const result = await db.execute({
    sql: `SELECT category_id, project_id, reason, updated_at
          FROM project_choices
          WHERE user_id = ?
          ORDER BY category_id ASC`,
    args: [userId],
  })
  return result.rows.map((row) => ({
    categoryId: String(row.category_id),
    projectId: String(row.project_id),
    reason: String(row.reason ?? ''),
    updatedAt: String(row.updated_at),
  }))
}

export async function setProjectChoice(
  userId: string,
  categoryId: string,
  projectId: string,
  reason: string,
): Promise<ProjectChoice> {
  const db = await database()
  const category = await db.execute({
    sql: 'SELECT id FROM categories WHERE id = ? AND user_id = ?',
    args: [categoryId, userId],
  })
  if (category.rows.length === 0) throw new ApiError(400, 'unknown_category')

  const project = await db.execute({
    sql: 'SELECT id FROM projects WHERE id = ? AND user_id = ?',
    args: [projectId, userId],
  })
  if (project.rows.length === 0) throw notFound()

  const link = await db.execute({
    sql: 'SELECT 1 FROM project_categories WHERE project_id = ? AND category_id = ?',
    args: [projectId, categoryId],
  })
  if (link.rows.length === 0) throw new ApiError(400, 'project_not_in_category')

  const updatedAt = now()
  await db.execute({
    sql: `INSERT INTO project_choices (category_id, project_id, user_id, reason, updated_at)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(category_id) DO UPDATE SET
            project_id = excluded.project_id,
            user_id = excluded.user_id,
            reason = excluded.reason,
            updated_at = excluded.updated_at`,
    args: [categoryId, projectId, userId, reason, updatedAt],
  })
  return { categoryId, projectId, reason, updatedAt }
}

export async function clearProjectChoice(userId: string, categoryId: string): Promise<void> {
  const db = await database()
  const category = await db.execute({
    sql: 'SELECT id FROM categories WHERE id = ? AND user_id = ?',
    args: [categoryId, userId],
  })
  if (category.rows.length === 0) throw new ApiError(400, 'unknown_category')
  await db.execute({
    sql: 'DELETE FROM project_choices WHERE category_id = ? AND user_id = ?',
    args: [categoryId, userId],
  })
}

/** Drops choices that point at this project for categories it no longer belongs to. */
async function dropStaleChoices(userId: string, projectId: string): Promise<void> {
  const db = await database()
  await db.execute({
    sql: `DELETE FROM project_choices
          WHERE user_id = ? AND project_id = ?
            AND category_id NOT IN (
              SELECT category_id FROM project_categories WHERE project_id = ?
            )`,
    args: [userId, projectId, projectId],
  })
}

async function assertCategoriesOwned(userId: string, categoryIds: string[]): Promise<void> {
  if (categoryIds.length === 0) return
  const db = await database()
  const result = await db.execute({
    sql: `SELECT id FROM categories WHERE user_id = ? AND id IN (${categoryIds.map(() => '?').join(', ')})`,
    args: [userId, ...categoryIds],
  })
  if (result.rows.length !== categoryIds.length) throw new ApiError(400, 'unknown_category')
}

function categoryStatements(projectId: string, categoryIds: string[]): InStatement[] {
  return [
    { sql: 'DELETE FROM project_categories WHERE project_id = ?', args: [projectId] },
    ...categoryIds.map((categoryId, index) => ({
      sql: 'INSERT INTO project_categories (project_id, category_id, position) VALUES (?, ?, ?)',
      args: [projectId, categoryId, index + 1],
    })),
  ]
}

function linkStatements(projectId: string, links: ProjectDraft['links']): InStatement[] {
  return [
    { sql: 'DELETE FROM project_links WHERE project_id = ?', args: [projectId] },
    ...links.map((link, index) => ({
      sql: 'INSERT INTO project_links (id, project_id, title, url, position) VALUES (?, ?, ?, ?, ?)',
      args: [randomUUID(), projectId, link.title, link.url, index + 1],
    })),
  ]
}

function coverStatements(projectId: string, cover: string): InStatement[] {
  if (cover === '') {
    return [{ sql: 'DELETE FROM project_covers WHERE project_id = ?', args: [projectId] }]
  }
  return [
    {
      sql: `INSERT INTO project_covers (project_id, data) VALUES (?, ?)
            ON CONFLICT(project_id) DO UPDATE SET data = excluded.data`,
      args: [projectId, cover],
    },
  ]
}

export async function createProject(userId: string, input: ProjectDraft): Promise<Project> {
  await assertCategoriesOwned(userId, input.categoryIds)
  const id = randomUUID()
  const timestamp = now()
  const db = await database()
  await db.batch(
    [
      {
        sql: `INSERT INTO projects (
                id, user_id, name, description, agents, version_label, tech_stack, local_path,
                env_notes, notes, client_name, started_on, delivered_on, status, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          userId,
          input.name,
          input.description,
          JSON.stringify(input.agents),
          input.versionLabel,
          input.techStack,
          input.localPath,
          input.envNotes,
          input.notes,
          input.clientName,
          input.startedOn,
          input.deliveredOn,
          input.status,
          timestamp,
          timestamp,
        ],
      },
      ...categoryStatements(id, input.categoryIds),
      ...linkStatements(id, input.links),
      ...coverStatements(id, input.cover),
    ],
    'write',
  )
  return getProject(userId, id)
}

export async function updateProject(userId: string, id: string, patch: ProjectPatch): Promise<Project> {
  await getProject(userId, id)
  if (patch.categoryIds !== undefined) await assertCategoriesOwned(userId, patch.categoryIds)

  const columns: Record<string, string> = {
    name: 'name',
    description: 'description',
    versionLabel: 'version_label',
    techStack: 'tech_stack',
    localPath: 'local_path',
    envNotes: 'env_notes',
    notes: 'notes',
    clientName: 'client_name',
    startedOn: 'started_on',
    deliveredOn: 'delivered_on',
    status: 'status',
  }
  const assignments: string[] = []
  const args: string[] = []
  for (const [key, column] of Object.entries(columns)) {
    const value = patch[key as keyof ProjectPatch]
    if (typeof value === 'string') {
      assignments.push(`${column} = ?`)
      args.push(value)
    }
  }
  if (patch.agents !== undefined) {
    assignments.push('agents = ?')
    args.push(JSON.stringify(patch.agents))
  }
  assignments.push('updated_at = ?')
  args.push(now())

  const statements: InStatement[] = [
    {
      sql: `UPDATE projects SET ${assignments.join(', ')} WHERE id = ? AND user_id = ?`,
      args: [...args, id, userId],
    },
  ]
  if (patch.categoryIds !== undefined) statements.push(...categoryStatements(id, patch.categoryIds))
  if (patch.links !== undefined) statements.push(...linkStatements(id, patch.links))
  if (patch.cover !== undefined) statements.push(...coverStatements(id, patch.cover))

  const db = await database()
  await db.batch(statements, 'write')
  if (patch.categoryIds !== undefined) await dropStaleChoices(userId, id)
  return getProject(userId, id)
}

export async function deleteProject(userId: string, id: string): Promise<void> {
  await getProject(userId, id)
  const db = await database()
  await db.batch(
    [
      { sql: 'DELETE FROM project_links WHERE project_id = ?', args: [id] },
      { sql: 'DELETE FROM project_categories WHERE project_id = ?', args: [id] },
      { sql: 'DELETE FROM project_covers WHERE project_id = ?', args: [id] },
      { sql: 'DELETE FROM project_choices WHERE project_id = ? AND user_id = ?', args: [id, userId] },
      { sql: 'DELETE FROM projects WHERE id = ? AND user_id = ?', args: [id, userId] },
    ],
    'write',
  )
}
