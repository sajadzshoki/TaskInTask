import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { pickCategoryColor } from '../categoryColors'
import type { Category, Task, TaskChange, TaskDraft } from '../types'

export const LOAD_ERROR_MESSAGE = 'اتصال به سرور برقرار نشد.'
export const ACTION_ERROR_MESSAGE = 'ذخیره تغییرات انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.'
export const REFRESH_ERROR_MESSAGE = 'بارگذاری دوباره انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.'

export type LoadStatus = 'loading' | 'ready' | 'error'

export interface SubtaskChange {
  title?: string
  completed?: boolean
}

/**
 * Central application state. Data lives on the server; every change is sent
 * to the API and the local copy is updated from the server's response.
 */
export function useWorkspace() {
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [categories, setCategories] = useState<Category[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [actionError, setActionError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const startedRef = useRef(false)

  const load = useCallback(async () => {
    setStatus('loading')
    try {
      const state = await api.loadState()
      setCategories(state.categories)
      setTasks(state.tasks)
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [])

  /**
   * Fetches the latest data without leaving the current screen: open cards and
   * unsaved drafts stay as they are. Used by the header refresh button.
   */
  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      const state = await api.loadState()
      setCategories(state.categories)
      setTasks(state.tasks)
      setActionError(null)
      setStatus('ready')
    } catch {
      setActionError(REFRESH_ERROR_MESSAGE)
      setStatus((current) => (current === 'ready' ? current : 'error'))
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    void load()
  }, [load])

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

  // ----- Tasks -----

  const createTask = useCallback(
    (draft: TaskDraft) =>
      run(async () => {
        const task = await api.createTask(draft)
        setTasks((prev) => [task, ...prev])
      }),
    [run],
  )

  const updateTask = useCallback(
    (id: string, patch: TaskChange) =>
      run(async () => {
        const task = await api.updateTask(id, patch)
        setTasks((prev) => prev.map((item) => (item.id === id ? task : item)))
      }),
    [run],
  )

  const deleteTask = useCallback(
    (id: string) =>
      run(async () => {
        await api.deleteTask(id)
        setTasks((prev) => prev.filter((task) => task.id !== id))
      }),
    [run],
  )

  // ----- Subtasks (each change returns the parent task) -----

  const createSubtask = useCallback(
    (taskId: string, title: string) =>
      run(async () => {
        const task = await api.createSubtask(taskId, title)
        setTasks((prev) => prev.map((item) => (item.id === taskId ? task : item)))
      }),
    [run],
  )

  const updateSubtask = useCallback(
    (taskId: string, subtaskId: string, change: SubtaskChange) =>
      run(async () => {
        const task = await api.updateSubtask(subtaskId, change)
        setTasks((prev) => prev.map((item) => (item.id === taskId ? task : item)))
      }),
    [run],
  )

  const deleteSubtask = useCallback(
    (taskId: string, subtaskId: string) =>
      run(async () => {
        const task = await api.deleteSubtask(subtaskId)
        setTasks((prev) => prev.map((item) => (item.id === taskId ? task : item)))
      }),
    [run],
  )

  // ----- Prompts (each change returns the parent task) -----

  const createPrompt = useCallback(
    (taskId: string, input: { title: string; content: string }) =>
      run(async () => {
        const task = await api.createPrompt(taskId, input)
        setTasks((prev) => prev.map((item) => (item.id === taskId ? task : item)))
      }),
    [run],
  )

  const updatePrompt = useCallback(
    (taskId: string, promptId: string, patch: { title?: string; content?: string }) =>
      run(async () => {
        const task = await api.updatePrompt(promptId, patch)
        setTasks((prev) => prev.map((item) => (item.id === taskId ? task : item)))
      }),
    [run],
  )

  const setPromptExecuted = useCallback(
    (taskId: string, promptId: string, executed: boolean) =>
      run(async () => {
        const task = await api.updatePrompt(promptId, { executed })
        setTasks((prev) => prev.map((item) => (item.id === taskId ? task : item)))
      }),
    [run],
  )

  const deletePrompt = useCallback(
    (taskId: string, promptId: string) =>
      run(async () => {
        const task = await api.deletePrompt(promptId)
        setTasks((prev) => prev.map((item) => (item.id === taskId ? task : item)))
      }),
    [run],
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
      }),
    [run],
  )

  return {
    status,
    reload: load,
    refresh,
    refreshing,
    categories,
    tasks,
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
  }
}
