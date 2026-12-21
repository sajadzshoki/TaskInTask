import { useCallback, useEffect, useRef, useState } from 'react'
import { api, taskListCacheKey } from '../api'
import { CACHE_KEYS, cachedRead, peekCache } from '../dataCache'
import { pickCategoryColor } from '../categoryColors'
import { getHashCategory } from '../routing'
import {
  TASK_PAGE_SIZE,
  type Category,
  type Task,
  type TaskChange,
  type TaskDraft,
  type TaskListFilters,
  type WorkspaceStats,
  type WorkspaceState,
} from '../types'

export const LOAD_ERROR_MESSAGE = 'اتصال به سرور برقرار نشد.'
export const ACTION_ERROR_MESSAGE = 'ذخیره تغییرات انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.'
export const REFRESH_ERROR_MESSAGE = 'بارگذاری دوباره انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.'

export type LoadStatus = 'loading' | 'ready' | 'error'

export const EMPTY_FILTERS: TaskListFilters = {
  categoryId: null,
  status: null,
  from: '',
  to: '',
  query: '',
}

export interface SubtaskChange {
  title?: string
  completed?: boolean
}

/**
 * Central application state. Categories and counts come from one request; the
 * task list matching the current filters is loaded in full so completion view
 * and paging can happen locally. Every change is sent to the API and the local
 * copy is updated from the server's response.
 */
export function useWorkspace() {
  const cachedState = peekCache<WorkspaceState>(CACHE_KEYS.workspace)
  const [status, setStatus] = useState<LoadStatus>(cachedState ? 'ready' : 'loading')
  const [categories, setCategories] = useState<Category[]>(cachedState?.categories ?? [])
  const [stats, setStats] = useState<WorkspaceStats | null>(cachedState?.stats ?? null)

  const [filters, setFiltersState] = useState<TaskListFilters>(() => ({
    ...EMPTY_FILTERS,
    categoryId: getHashCategory(),
  }))
  const [page, setPageState] = useState(1)
  /** Full list for the current server filters. Completion view and paging happen in the UI. */
  const [allTasks, setAllTasks] = useState<Task[]>(
    () =>
      peekCache<Task[]>(
        taskListCacheKey({ ...EMPTY_FILTERS, categoryId: getHashCategory() }),
      ) ?? [],
  )
  const [listStatus, setListStatus] = useState<LoadStatus>(() =>
    peekCache(taskListCacheKey({ ...EMPTY_FILTERS, categoryId: getHashCategory() }))
      ? 'ready'
      : 'loading',
  )

  const [actionError, setActionError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  /** Latest filters, read by mutations. Only the newest list request may update the list. */
  const filtersRef = useRef<TaskListFilters>(EMPTY_FILTERS)
  const listRequestRef = useRef(0)

  const fetchMeta = useCallback(async (force = false): Promise<boolean> => {
    try {
      const state = await api.loadState(force)
      setCategories(state.categories)
      setStats(state.stats)
      return true
    } catch {
      return false
    }
  }, [])

  /**
   * Loads every task that matches the filters (all pages). The completion switch
   * and pagination then work on this local list without another network trip.
   */
  const fetchList = useCallback(async (
    nextFilters: TaskListFilters,
    showLoading: boolean,
    force = false,
  ): Promise<boolean> => {
    const requestId = ++listRequestRef.current
    const key = taskListCacheKey(nextFilters)
    const cached = force ? undefined : peekCache<Task[]>(key)
    if (cached) {
      setAllTasks(cached)
      setListStatus('ready')
      return true
    }
    if (showLoading) setListStatus('loading')
    try {
      const items = await cachedRead(
        key,
        async () => {
          const first = await api.listTasks(nextFilters, 1)
          const loaded = [...first.items]
          const pageCount = Math.max(1, Math.ceil(first.total / TASK_PAGE_SIZE))
          for (let pageNumber = 2; pageNumber <= pageCount; pageNumber += 1) {
            const next = await api.listTasks(nextFilters, pageNumber)
            loaded.push(...next.items)
          }
          return loaded
        },
        force,
      )
      if (requestId !== listRequestRef.current) return true
      setAllTasks(items)
      setListStatus('ready')
      return true
    } catch {
      if (requestId !== listRequestRef.current) return true
      if (showLoading) setListStatus('error')
      return false
    }
  }, [])

  const reloadList = useCallback(async () => {
    if (!(await fetchList(filtersRef.current, false))) setActionError(REFRESH_ERROR_MESSAGE)
  }, [fetchList])

  const refreshMeta = useCallback(async () => {
    if (!(await fetchMeta())) setActionError(REFRESH_ERROR_MESSAGE)
  }, [fetchMeta])

  // Load categories and counts once on start.
  useEffect(() => {
    void fetchMeta().then((ok) => setStatus(ok ? 'ready' : 'error'))
  }, [fetchMeta])

  // Reload the full list whenever the server-side filters change (not on page change).
  const filtersKey = JSON.stringify(filters)
  useEffect(() => {
    const nextFilters = JSON.parse(filtersKey) as TaskListFilters
    filtersRef.current = nextFilters
    void fetchList(nextFilters, true)
  }, [filtersKey, fetchList])

  /** Full reload: categories, counts and the task list. Used by the header refresh and the error retry. */
  const reload = useCallback(async () => {
    setStatus('loading')
    const ok = await fetchMeta(true)
    setStatus(ok ? 'ready' : 'error')
    await fetchList(filtersRef.current, true, true)
  }, [fetchMeta, fetchList])

  /**
   * Fetches the latest data without leaving the current screen: open cards and
   * unsaved drafts stay as they are. Used by the header refresh button.
   */
  const refresh = useCallback(async () => {
    setRefreshing(true)
    const metaOk = await fetchMeta(true)
    const listOk = await fetchList(filtersRef.current, false, true)
    setRefreshing(false)
    setActionError(metaOk && listOk ? null : REFRESH_ERROR_MESSAGE)
  }, [fetchMeta, fetchList])

  const setFilters = useCallback((patch: Partial<TaskListFilters>) => {
    setFiltersState((prev) => ({ ...prev, ...patch }))
    setPageState(1)
  }, [])

  const setPage = useCallback((next: number) => setPageState(next), [])

  /** Runs a mutation, reporting failures in the action banner. Resolves to success. */
  const run = useCallback(async (action: () => Promise<void>): Promise<boolean> => {
    try {
      await action()
      setActionError(null)
      return true
    } catch {
      setActionError(ACTION_ERROR_MESSAGE)
      return false
    }
  }, [])

  const dismissActionError = useCallback(() => setActionError(null), [])

  const replaceTask = useCallback((task: Task) => {
    setAllTasks((prev) => prev.map((item) => (item.id === task.id ? task : item)))
  }, [])

  // ----- Tasks -----

  const createTask = useCallback(
    (draft: TaskDraft) =>
      run(async () => {
        await api.createTask(draft)
        await refreshMeta()
        // A new task is the most recent, so it belongs on the first page.
        setPageState(1)
        await reloadList()
      }),
    [run, refreshMeta, reloadList],
  )

  const updateTask = useCallback(
    (id: string, patch: TaskChange) =>
      run(async () => {
        const task = await api.updateTask(id, patch)
        replaceTask(task)
        // Counts and the order (favourites, last update) can change.
        await Promise.all([refreshMeta(), reloadList()])
      }),
    [run, replaceTask, refreshMeta, reloadList],
  )

  const deleteTask = useCallback(
    (id: string) =>
      run(async () => {
        await api.deleteTask(id)
        setAllTasks((prev) => prev.filter((task) => task.id !== id))
        await Promise.all([refreshMeta(), reloadList()])
      }),
    [run, refreshMeta, reloadList],
  )

  // ----- Subtasks (each change returns the parent task) -----

  const createSubtask = useCallback(
    (taskId: string, title: string) =>
      run(async () => {
        replaceTask(await api.createSubtask(taskId, title))
        await refreshMeta()
      }),
    [run, replaceTask, refreshMeta],
  )

  const updateSubtask = useCallback(
    (subtaskId: string, change: SubtaskChange) =>
      run(async () => {
        replaceTask(await api.updateSubtask(subtaskId, change))
        await refreshMeta()
      }),
    [run, replaceTask, refreshMeta],
  )

  const deleteSubtask = useCallback(
    (subtaskId: string) =>
      run(async () => {
        replaceTask(await api.deleteSubtask(subtaskId))
        await refreshMeta()
      }),
    [run, replaceTask, refreshMeta],
  )

  // ----- Prompts (each change returns the parent task) -----

  const createPrompt = useCallback(
    (taskId: string, input: { title: string; content: string }) =>
      run(async () => {
        replaceTask(await api.createPrompt(taskId, input))
      }),
    [run, replaceTask],
  )

  const updatePrompt = useCallback(
    (promptId: string, patch: { title?: string; content?: string }) =>
      run(async () => {
        replaceTask(await api.updatePrompt(promptId, patch))
      }),
    [run, replaceTask],
  )

  const setPromptExecuted = useCallback(
    (promptId: string, executed: boolean) =>
      run(async () => {
        replaceTask(await api.updatePrompt(promptId, { executed }))
      }),
    [run, replaceTask],
  )

  const deletePrompt = useCallback(
    (promptId: string) =>
      run(async () => {
        replaceTask(await api.deletePrompt(promptId))
      }),
    [run, replaceTask],
  )

  // ----- Categories -----

  const createCategory = useCallback(
    (name: string) =>
      run(async () => {
        const color = pickCategoryColor(categories.map((category) => category.color))
        const category = await api.createCategory({ name, color })
        setCategories((prev) => [...prev, category])
      }),
    [run, categories],
  )

  const updateCategory = useCallback(
    (id: string, patch: Partial<Pick<Category, 'name' | 'color'>>) =>
      run(async () => {
        const category = await api.updateCategory(id, patch)
        setCategories((prev) => prev.map((item) => (item.id === id ? category : item)))
      }),
    [run],
  )

  const deleteCategory = useCallback(
    (id: string) =>
      run(async () => {
        await api.deleteCategory(id)
        setCategories((prev) => prev.filter((category) => category.id !== id))
        // The server detaches the category's tasks; mirror that locally.
        setAllTasks((prev) =>
          prev.map((task) => (task.categoryId === id ? { ...task, categoryId: null } : task)),
        )
        // If the deleted category was being viewed, go back to "All".
        if (filtersRef.current.categoryId === id) setFilters({ categoryId: null })
        await Promise.all([refreshMeta(), reloadList()])
      }),
    [run, setFilters, refreshMeta, reloadList],
  )

  /** Applies a new category order at once, then saves it. Restores the saved order if saving fails. */
  const reorderCategories = useCallback(
    (ids: string[]) => {
      setCategories((prev) => {
        const byId = new Map(prev.map((category) => [category.id, category]))
        return ids.flatMap((id) => {
          const category = byId.get(id)
          return category ? [category] : []
        })
      })
      void run(async () => {
        setCategories(await api.reorderCategories(ids))
      }).then((ok) => {
        if (!ok) void refreshMeta()
      })
    },
    [run, refreshMeta],
  )

  return {
    status,
    listStatus,
    reload,
    refresh,
    refreshing,
    categories,
    stats,
    /** Every task matching the current server filters (before completion view / paging). */
    allTasks,
    filters,
    setFilters,
    page,
    setPage,
    actionError,
    dismissActionError,
    createTask,
    updateTask,
    deleteTask,
    createSubtask,
    updateSubtask,
    deleteSubtask,
    createPrompt,
    updatePrompt,
    setPromptExecuted,
    deletePrompt,
    createCategory,
    updateCategory,
    deleteCategory,
    reorderCategories,
  }
}
