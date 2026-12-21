/** Lightweight hash routing between the task manager, projects, and marketing CRM. */

export type AppArea = 'tasks' | 'marketing' | 'projects'

const MARKETING_HASH = '#/marketing'
const PROJECTS_HASH = '#/projects'

const ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/

function splitHash(hash: string): { path: string; query: URLSearchParams } {
  const raw = hash.replace(/^#/, '')
  const index = raw.indexOf('?')
  if (index === -1) return { path: raw, query: new URLSearchParams() }
  return { path: raw.slice(0, index), query: new URLSearchParams(raw.slice(index + 1)) }
}

export function getAppArea(hash = window.location.hash): AppArea {
  const { path } = splitHash(hash)
  if (path === '/marketing' || path.startsWith('/marketing/')) return 'marketing'
  if (path === '/projects' || path.startsWith('/projects/')) return 'projects'
  return 'tasks'
}

/** Project id from `#/projects/<id>`, or null on the project list. */
export function getProjectId(hash = window.location.hash): string | null {
  const { path } = splitHash(hash)
  if (!path.startsWith('/projects/')) return null
  const id = decodeURIComponent(path.slice('/projects/'.length).replace(/\/$/, ''))
  return ID_PATTERN.test(id) ? id : null
}

/** Category selected through the address, e.g. `#/?category=<id>`. */
export function getHashCategory(hash = window.location.hash): string | null {
  const value = splitHash(hash).query.get('category')
  return value && ID_PATTERN.test(value) ? value : null
}

export function tasksHref(categoryId?: string | null): string {
  return categoryId ? `#/?category=${encodeURIComponent(categoryId)}` : '#/'
}

export function marketingHref(): string {
  return MARKETING_HASH
}

export function projectsHref(categoryId?: string | null): string {
  return categoryId ? `${PROJECTS_HASH}?category=${encodeURIComponent(categoryId)}` : PROJECTS_HASH
}

export function projectHref(id: string): string {
  return `${PROJECTS_HASH}/${encodeURIComponent(id)}`
}

export function navigateTo(area: AppArea): void {
  window.location.hash =
    area === 'marketing' ? MARKETING_HASH : area === 'projects' ? PROJECTS_HASH : '#/'
}

/** Updates the category in the current address without adding a history entry. */
export function replaceHashCategory(basePath: string, categoryId: string | null): void {
  const next = categoryId
    ? `#${basePath}?category=${encodeURIComponent(categoryId)}`
    : `#${basePath}`
  if (window.location.hash === next) return
  if (window.location.hash === '' && next === '#/') return
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${next}`)
}
