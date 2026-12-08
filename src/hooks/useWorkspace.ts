import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { pickCategoryColor } from '../categoryColors'
import {
  TASK_PAGE_SIZE,
  type Category,
  type Task,
  type TaskChange,
  type TaskDraft,
  type TaskListFilters,
  type WorkspaceStats,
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

interface ListQuery {
  filters: TaskListFilters
  page: number
}

export interface SubtaskChange {
  title?: string
  completed?: boolean
}

/**
 * Central application state. Categories and counts come from one request; the
 * task list is one page at a time, filtered on the server. Every change is sent
 * to the API and the local copy is updated from the server's response.
 */
export function useWorkspace() {
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [categories, setCategories] = useState<Category[]>([])
  const [stats, setStats] = useState<WorkspaceStats | null>(null)

  const [filters, setFiltersState] = useState<TaskListFilters>(EMPTY_FILTERS)
  const [page, setPageState] = useState(1)
  const [tasks, setTasks] = useState<Task[]>([])
  const [total, setTotal] = useState(0)
  const [listStatus, setListStatus] = useState<LoadStatus>('loading')

  const [actionError, setActionError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  /** Latest query, read by mutations. Only the newest list request may update the list. */
  const queryRef = useRef<ListQuery>({ filters: EMPTY_FILTERS, page: 1 })
  const listRequestRef = useRef(0)

  const fetchMeta = useCallback(async (): Promise<boolean> => {
    try {
      const state = await api.loadState()
      setCategories(state.categories)
      setStats(state.stats)
      return true
    } catch {
      return false
    }
  }, [])

  /** Loads one page. `showLoading` replaces the list with a skeleton; background reloads keep it visible. */
  const fetchList = useCallback(async (query: ListQuery, showLoading: boolean): Promise<boolean> => {
    const requestId = ++listRequestRef.current
    if (showLoading) setListStatus('loading')
    try {
      const result = await api.listTasks(query.filters, query.page)
      if (requestId !== listRequestRef.current) return true
      // The page is past the end (for example, after a delete): show the last page instead.
      const lastPage = Math.max(1, Math.ceil(result.total / TASK_PAGE_SIZE))
      if (query.page > lastPage) {
        setPageState(lastPage)
        return true
      }
      setTasks(result.items)
      setTotal(result.total)
      setListStatus('ready')
      return true
    } catch {
      if (requestId !== listRequestRef.current) return true
      if (showLoading) setListStatus('error')
      return false
    }
  }, [])

  const reloadList = useCallback(async () => {
    if (!(await fetchList(queryRef.current, false))) setActionError(REFRESH_ERROR_MESSAGE)
  }, [fetchList])

  const refreshMeta = useCallback(async () => {
    if (!(await fetchMeta())) setActionError(REFRESH_ERROR_MESSAGE)
  }, [fetchMeta])

  // Load categories and counts once on start.
  useEffect(() => {
    void fetchMeta().then((ok) => setStatus(ok ? 'ready' : 'error'))
  }, [fetchMeta])

  // Reload the list whenever the filters or the page change.
  const queryKey = JSON.stringify({ filters, page })
  useEffect(() => {
    const query = JSON.parse(queryKey) as ListQuery
    queryRef.current = query
    void fetchList(query, true)
  }, [queryKey, fetchList])

  /** Full reload: categories, counts and the current page. Used by the header refresh and the error retry. */
  const reload = useCallback(async () => {
    setStatus('loading')
    const ok = await fetchMeta()
    setStatus(ok ? 'ready' : 'error')
    await fetchList(queryRef.current, true)
  }, [fetchMeta, fetchList])

  /**
   * Fetches the latest data without leaving the current screen: open cards and
   * unsaved drafts stay as they are. Used by the header refresh button.
   */
  const refresh = useCallback(async () => {
    setRefreshing(true)
    const metaOk = await fetchMeta()
    const listOk = await fetchList(queryRef.current, false)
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
    setTasks((prev) => prev.map((item) => (item.id === task.id ? task : item)))
  }, [])

  // ----- Tasks -----

  const createTask = useCallback(
    (draft: TaskDraft) =>
      run(async () => {
        await api.createTask(draft)
        await refreshMeta()
        // A new task is the most recent, so it belongs on the first page.
        // Moving to page 1 reloads the list through the query effect.
        if (queryRef.current.page !== 1) setPageState(1)
        else await reloadList()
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
        setTasks((prev) => prev.filter((task) => task.id !== id))
        setTotal((count) => Math.max(0, count - 1))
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
        setTasks((prev) =>
          prev.map((task) => (task.categoryId === id ? { ...task, categoryId: null } : task)),
        )
        // If the deleted category was being viewed, go back to "All".
        if (queryRef.current.filters.categoryId === id) setFilters({ categoryId: null })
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
    tasks,
    total,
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
