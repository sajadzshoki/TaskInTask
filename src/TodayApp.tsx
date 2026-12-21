import { useCallback, useEffect, useState } from 'react'
import { api, taskListCacheKey } from './api'
import { CACHE_KEYS, peekCache } from './dataCache'
import { formatScheduledAt, todayDayKey, toLocalDateKey } from './dateUtils'
import { EMPTY_FILTERS } from './hooks/useWorkspace'
import { useSession } from './components/SessionGate'
import { useTheme } from './hooks/useTheme'
import { isTaskDone } from './taskUtils'
import { projectHref, tasksHref } from './routing'
import { PageHeader } from './components/PageHeader'
import { EmptyState } from './components/EmptyState'
import { TaskListSkeleton } from './components/TaskListSkeleton'
import type { Category, Task, WorkspaceState } from './types'
import type { Project } from '../shared/projects'

type LoadStatus = 'loading' | 'ready' | 'error'

function openTasks(tasks: Task[]): { overdue: Task[]; today: Task[] } {
  const today = todayDayKey()
  const overdue: Task[] = []
  const dueToday: Task[] = []
  for (const task of tasks) {
    if (isTaskDone(task)) continue
    const day = toLocalDateKey(task.scheduledAt)
    if (day < today) overdue.push(task)
    else if (day === today) dueToday.push(task)
  }
  overdue.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
  dueToday.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
  return { overdue, today: dueToday }
}

function TaskLinks({ tasks, categories }: { tasks: Task[]; categories: Category[] }) {
  const names = new Map(categories.map((category) => [category.id, category.name]))
  return (
    <ul className="today-list">
      {tasks.map((task) => (
        <li key={task.id}>
          <a href={tasksHref(task.categoryId)}>
            <span className="today-item-title">{task.title}</span>
            <span className="today-item-meta">
              {task.categoryId ? (names.get(task.categoryId) ?? 'بدون دسته') : 'بدون دسته'}
              {' · '}
              {formatScheduledAt(task.scheduledAt)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

export function TodayApp() {
  const { theme, toggleTheme } = useTheme()
  const { logout } = useSession()
  const cachedTasks = peekCache<Task[]>(taskListCacheKey(EMPTY_FILTERS))
  const cachedProjects = peekCache<Project[]>(CACHE_KEYS.projects)
  const cachedWorkspace = peekCache<WorkspaceState>(CACHE_KEYS.workspace)
  const [status, setStatus] = useState<LoadStatus>(
    cachedTasks && cachedProjects && cachedWorkspace ? 'ready' : 'loading',
  )
  const [tasks, setTasks] = useState<Task[]>(cachedTasks ?? [])
  const [projects, setProjects] = useState<Project[]>(cachedProjects ?? [])
  const [categories, setCategories] = useState<Category[]>(cachedWorkspace?.categories ?? [])
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (force = false): Promise<boolean> => {
    try {
      const [taskList, projectList, workspace] = await Promise.all([
        api.loadAllTasks(EMPTY_FILTERS, force),
        api.projects.list(null, force),
        api.loadState(force),
      ])
      setTasks(taskList)
      setProjects(projectList)
      setCategories(workspace.categories)
      return true
    } catch {
      return false
    }
  }, [])

  useEffect(() => {
    void load().then((ok) => setStatus(ok ? 'ready' : 'error'))
  }, [load])

  const refresh = async () => {
    setRefreshing(true)
    const ok = await load(true)
    setRefreshing(false)
    setStatus(ok ? 'ready' : 'error')
    setError(ok ? null : 'بارگذاری دوباره انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.')
  }

  const groups = openTasks(tasks)
  const activeProjects = projects.filter((project) => project.status === 'in_progress')
  const empty = groups.overdue.length === 0 && groups.today.length === 0 && activeProjects.length === 0

  return (
    <div className="app">
      <PageHeader
        title="امروز"
        area="today"
        theme={theme}
        onToggleTheme={toggleTheme}
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        onLogout={logout}
      />
      <main className="app-main">
        <div className="app-content">
          {error && (
            <p className="today-error" role="alert">
              {error}
            </p>
          )}
          {status === 'loading' && <TaskListSkeleton />}
          {status === 'error' && (
            <EmptyState title="بارگذاری امروز انجام نشد" message="اتصال را بررسی کن و دوباره تلاش کن.">
              <button type="button" className="button button-secondary" onClick={() => void refresh()}>
                تلاش دوباره
              </button>
            </EmptyState>
          )}
          {status === 'ready' && empty && (
            <EmptyState title="برای امروز کاری نمانده" message="تسک عقب‌افتاده یا امروز، و پروژه در حال اجرا، اینجا دیده می‌شود." />
          )}
          {status === 'ready' && !empty && (
            <div className="today-sections">
              {groups.overdue.length > 0 && (
                <section className="today-section">
                  <h2>عقب‌افتاده</h2>
                  <TaskLinks tasks={groups.overdue} categories={categories} />
                </section>
              )}
              {groups.today.length > 0 && (
                <section className="today-section">
                  <h2>تسک‌های امروز</h2>
                  <TaskLinks tasks={groups.today} categories={categories} />
                </section>
              )}
              {activeProjects.length > 0 && (
                <section className="today-section">
                  <h2>پروژه‌های در حال اجرا</h2>
                  <ul className="today-list">
                    {activeProjects.map((project) => (
                      <li key={project.id}>
                        <a href={projectHref(project.id)}>
                          <span className="today-item-title">{project.name}</span>
                          {project.versionLabel && <span className="today-item-meta">{project.versionLabel}</span>}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
