/** Lightweight hash routing between the task manager and marketing CRM. */

export type AppArea = 'tasks' | 'marketing'

const MARKETING_HASH = '#/marketing'

export function getAppArea(hash = window.location.hash): AppArea {
  return hash === MARKETING_HASH || hash.startsWith(`${MARKETING_HASH}/`) ? 'marketing' : 'tasks'
}

export function tasksHref(): string {
  return '#/'
}

export function marketingHref(): string {
  return MARKETING_HASH
}

export function navigateTo(area: AppArea): void {
  window.location.hash = area === 'marketing' ? MARKETING_HASH : '#/'
}
