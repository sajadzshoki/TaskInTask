/**
 * In-memory cache for API reads, kept while the user moves between pages.
 * It lives only in this browser tab and is cleared on logout or when the session ends.
 */

const values = new Map<string, unknown>()
const inflight = new Map<string, Promise<unknown>>()
/** Bumped whenever cached data is invalidated, so a response that started earlier cannot restore stale data. */
let generation = 0

export function peekCache<T>(key: string): T | undefined {
  return values.get(key) as T | undefined
}

export function hasCache(key: string): boolean {
  return values.has(key)
}

export function writeCache<T>(key: string, value: T): void {
  values.set(key, value)
}

export function cachedRead<T>(key: string, load: () => Promise<T>, force = false): Promise<T> {
  if (!force && values.has(key)) return Promise.resolve(values.get(key) as T)

  const pending = inflight.get(key)
  if (!force && pending) return pending as Promise<T>

  const startedGeneration = generation
  const request = load()
    .then((value) => {
      if (startedGeneration === generation) values.set(key, value)
      return value
    })
    .finally(() => {
      if (inflight.get(key) === request) inflight.delete(key)
    })

  inflight.set(key, request)
  return request
}

/** Removes cached entries whose key starts with one of the prefixes. */
export function invalidateCache(...prefixes: string[]): void {
  generation += 1
  const matches = (key: string) => prefixes.some((prefix) => key === prefix || key.startsWith(prefix))
  for (const key of [...values.keys()]) {
    if (matches(key)) values.delete(key)
  }
  for (const key of [...inflight.keys()]) {
    if (matches(key)) inflight.delete(key)
  }
}

export function clearCache(): void {
  generation += 1
  values.clear()
  inflight.clear()
}

/** Runs a write request and drops cached reads that the write can change. */
export async function afterWrite<T>(request: Promise<T>, ...prefixes: string[]): Promise<T> {
  const result = await request
  invalidateCache(...prefixes)
  return result
}

export const CACHE_KEYS = {
  workspace: 'workspace',
  tasks: 'tasks:',
  projects: 'projects',
  projectChoices: 'project-choices',
  documents: 'documents',
  marketingState: 'marketing:state',
  marketingContacts: 'marketing:contacts:',
} as const
