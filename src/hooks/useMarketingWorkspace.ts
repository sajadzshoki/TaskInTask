import { useCallback, useEffect, useRef, useState } from 'react'
import { api, marketingListCacheKey } from '../api'
import { CACHE_KEYS, cachedRead, peekCache } from '../dataCache'
import {
  MARKETING_PAGE_SIZE,
  type MarketingApp,
  type MarketingContact,
  type MarketingContactDraft,
  type MarketingContactFilters,
  type MarketingStats,
  type MarketingWorkspaceState,
} from '../../shared/marketing'

export const LOAD_ERROR_MESSAGE = 'اتصال به سرور برقرار نشد.'
export const ACTION_ERROR_MESSAGE = 'ذخیره تغییرات انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.'
export const REFRESH_ERROR_MESSAGE = 'بارگذاری دوباره انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.'

export type LoadStatus = 'loading' | 'ready' | 'error'

export const EMPTY_MARKETING_FILTERS: MarketingContactFilters = {
  purpose: null,
  reception: null,
  appId: null,
  channel: null,
  query: '',
}

/**
 * Central marketing state. Apps and stats come from one request; contacts that
 * match the current filters are loaded in full so paging can happen locally.
 */
export function useMarketingWorkspace() {
  const cachedState = peekCache<MarketingWorkspaceState>(CACHE_KEYS.marketingState)
  const cachedContacts = peekCache<MarketingContact[]>(marketingListCacheKey(EMPTY_MARKETING_FILTERS))
  const [status, setStatus] = useState<LoadStatus>(cachedState ? 'ready' : 'loading')
  const [apps, setApps] = useState<MarketingApp[]>(cachedState?.apps ?? [])
  const [stats, setStats] = useState<MarketingStats | null>(cachedState?.stats ?? null)

  const [filters, setFiltersState] = useState<MarketingContactFilters>(EMPTY_MARKETING_FILTERS)
  const [page, setPageState] = useState(1)
  const [allContacts, setAllContacts] = useState<MarketingContact[]>(cachedContacts ?? [])
  const [listStatus, setListStatus] = useState<LoadStatus>(cachedContacts ? 'ready' : 'loading')

  const [actionError, setActionError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const filtersRef = useRef<MarketingContactFilters>(EMPTY_MARKETING_FILTERS)
  const listRequestRef = useRef(0)

  const fetchMeta = useCallback(async (force = false): Promise<boolean> => {
    try {
      const state = await api.marketing.loadState(force)
      setApps(state.apps)
      setStats(state.stats)
      return true
    } catch {
      return false
    }
  }, [])

  const fetchList = useCallback(
    async (
      nextFilters: MarketingContactFilters,
      showLoading: boolean,
      force = false,
    ): Promise<boolean> => {
      const requestId = ++listRequestRef.current
      const key = marketingListCacheKey(nextFilters)
      const cached = force ? undefined : peekCache<MarketingContact[]>(key)
      if (cached) {
        setAllContacts(cached)
        setListStatus('ready')
        return true
      }
      if (showLoading) setListStatus('loading')
      try {
        const items = await cachedRead(
          key,
          async () => {
            const first = await api.marketing.listContacts(nextFilters, 1)
            const loaded = [...first.items]
            const pageCount = Math.max(1, Math.ceil(first.total / MARKETING_PAGE_SIZE))
            for (let pageNumber = 2; pageNumber <= pageCount; pageNumber += 1) {
              const next = await api.marketing.listContacts(nextFilters, pageNumber)
              loaded.push(...next.items)
            }
            return loaded
          },
          force,
        )
        if (requestId !== listRequestRef.current) return true
        setAllContacts(items)
        setListStatus('ready')
        return true
      } catch {
        if (requestId !== listRequestRef.current) return true
        if (showLoading) setListStatus('error')
        return false
      }
    },
    [],
  )

  useEffect(() => {
    void fetchMeta().then((ok) => setStatus(ok ? 'ready' : 'error'))
  }, [fetchMeta])

  const filtersKey = JSON.stringify(filters)
  useEffect(() => {
    const nextFilters = JSON.parse(filtersKey) as MarketingContactFilters
    filtersRef.current = nextFilters
    void fetchList(nextFilters, true)
  }, [filtersKey, fetchList])

  const setFilters = useCallback((patch: Partial<MarketingContactFilters>) => {
    setFiltersState((current) => ({ ...current, ...patch }))
    setPageState(1)
  }, [])

  const setPage = useCallback((next: number) => {
    setPageState(Math.max(1, next))
  }, [])

  const dismissActionError = useCallback(() => setActionError(null), [])

  const reload = useCallback(async () => {
    setStatus('loading')
    const metaOk = await fetchMeta(true)
    const listOk = await fetchList(filtersRef.current, true, true)
    setStatus(metaOk ? 'ready' : 'error')
    if (!metaOk || !listOk) setActionError(REFRESH_ERROR_MESSAGE)
  }, [fetchMeta, fetchList])

  const refresh = useCallback(async () => {
    setRefreshing(true)
    setActionError(null)
    const metaOk = await fetchMeta(true)
    const listOk = await fetchList(filtersRef.current, false, true)
    if (!metaOk || !listOk) setActionError(REFRESH_ERROR_MESSAGE)
    setRefreshing(false)
  }, [fetchMeta, fetchList])

  const afterMutation = useCallback(
    async (ok: boolean) => {
      if (!ok) {
        setActionError(ACTION_ERROR_MESSAGE)
        return false
      }
      await Promise.all([fetchMeta(), fetchList(filtersRef.current, false)])
      return true
    },
    [fetchMeta, fetchList],
  )

  const createApp = useCallback(
    async (name: string): Promise<boolean> => {
      try {
        await api.marketing.createApp(name)
        return afterMutation(true)
      } catch {
        return afterMutation(false)
      }
    },
    [afterMutation],
  )

  const updateApp = useCallback(
    async (id: string, name: string): Promise<boolean> => {
      try {
        await api.marketing.updateApp(id, { name })
        return afterMutation(true)
      } catch {
        return afterMutation(false)
      }
    },
    [afterMutation],
  )

  const deleteApp = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        await api.marketing.deleteApp(id)
        return afterMutation(true)
      } catch {
        return afterMutation(false)
      }
    },
    [afterMutation],
  )

  const createContact = useCallback(
    async (draft: MarketingContactDraft): Promise<boolean> => {
      try {
        await api.marketing.createContact(draft)
        return afterMutation(true)
      } catch {
        return afterMutation(false)
      }
    },
    [afterMutation],
  )

  const updateContact = useCallback(
    async (id: string, draft: Partial<MarketingContactDraft>): Promise<boolean> => {
      try {
        await api.marketing.updateContact(id, draft)
        return afterMutation(true)
      } catch {
        return afterMutation(false)
      }
    },
    [afterMutation],
  )

  const deleteContact = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        await api.marketing.deleteContact(id)
        return afterMutation(true)
      } catch {
        return afterMutation(false)
      }
    },
    [afterMutation],
  )

  return {
    status,
    listStatus,
    apps,
    stats,
    allContacts,
    filters,
    setFilters,
    page,
    setPage,
    actionError,
    dismissActionError,
    refreshing,
    reload,
    refresh,
    createApp,
    updateApp,
    deleteApp,
    createContact,
    updateContact,
    deleteContact,
  }
}
