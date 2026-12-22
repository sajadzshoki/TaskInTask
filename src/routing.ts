/** Lightweight hash routing between the task manager, today, projects, files, and marketing CRM. */

export type AppArea = 'today' | 'tasks' | 'marketing' | 'projects' | 'files'

const MARKETING_HASH = '#/marketing'
const PROJECTS_HASH = '#/projects'
const TODAY_HASH = '#/today'
const FILES_HASH = '#/files'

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
  if (path === '/today' || path.startsWith('/today/')) return 'today'
  if (path === '/files' || path.startsWith('/files/')) return 'files'
  return 'tasks'
}

/** Project id from `#/projects/<id>`, or null on the project list. */
export function getProjectId(hash = window.location.hash): string | null {
  const { path } = splitHash(hash)
  if (!path.startsWith('/projects/')) return null
  const id = decodeURIComponent(path.slice('/projects/'.length).replace(/\/$/, ''))
  return ID_PATTERN.test(id) ? id : null
}

/** Document id from `#/files/<id>`, or null on the document list. */
export function getFileId(hash = window.location.hash): string | null {
  const { path } = splitHash(hash)
  if (!path.startsWith('/files/')) return null
  const id = decodeURIComponent(path.slice('/files/'.length).replace(/\/$/, ''))
  return ID_PATTERN.test(id) ? id : null
}

/** Category selected through the address, e.g. `#/?category=<id>`. */
export function getHashCategory(hash = window.location.hash): string | null {
  const value = splitHash(hash).query.get('category')
  return value && ID_PATTERN.test(value) ? value : null
}

/** Task to open from the address, e.g. `#/?task=<id>`. */
export function getHashTask(hash = window.location.hash): string | null {
  const value = splitHash(hash).query.get('task')
  return value && ID_PATTERN.test(value) ? value : null
}

export function tasksHref(categoryId?: string | null, taskId?: string | null): string {
  const params = new URLSearchParams()
  if (categoryId) params.set('category', categoryId)
  if (taskId && ID_PATTERN.test(taskId)) params.set('task', taskId)
  const query = params.toString()
  return query ? `#/?${query}` : '#/'
}

export function todayHref(): string {
  return TODAY_HASH
}

export function marketingHref(): string {
  return MARKETING_HASH
}

export function projectsHref(categoryId?: string | null): string {
  return categoryId ? `${PROJECTS_HASH}?category=${encodeURIComponent(categoryId)}` : PROJECTS_HASH
}

/** Open the new-project form, optionally preselecting a category. */
export function projectsNewHref(categoryId?: string | null): string {
  const params = new URLSearchParams()
  if (categoryId) params.set('category', categoryId)
  params.set('new', '1')
  return `${PROJECTS_HASH}?${params.toString()}`
}

/** True when the address asks to open the new-project form, e.g. `#/projects?new=1`. */
export function getHashNewProject(hash = window.location.hash): boolean {
  return splitHash(hash).query.get('new') === '1'
}

/** Drops `new=1` from the current address without adding a history entry. */
export function clearHashNewProject(): void {
  const { path, query } = splitHash(window.location.hash)
  if (query.get('new') !== '1') return
  query.delete('new')
  const nextQuery = query.toString()
  const next = nextQuery ? `#${path}?${nextQuery}` : `#${path || '/projects'}`
  if (window.location.hash === next) return
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${next}`)
}

export function projectHref(id: string): string {
  return `${PROJECTS_HASH}/${encodeURIComponent(id)}`
}

export function filesHref(): string {
  return FILES_HASH
}

export function fileHref(id: string): string {
  return `${FILES_HASH}/${encodeURIComponent(id)}`
}

export function navigateTo(area: AppArea): void {
  window.location.hash =
    area === 'marketing'
      ? MARKETING_HASH
      : area === 'projects'
        ? PROJECTS_HASH
        : area === 'today'
          ? TODAY_HASH
          : area === 'files'
            ? FILES_HASH
            : '#/'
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
