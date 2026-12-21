import { useCallback, useEffect, useState } from 'react'
import { api, taskListCacheKey } from './api'
import { CACHE_KEYS, peekCache } from './dataCache'
import { formatScheduledAt, todayDayKey, toLocalDateKey } from './dateUtils'
import { EMPTY_FILTERS } from './hooks/useWorkspace'
import { useSession } from './components/SessionGate'
import { useTheme } from './hooks/useTheme'
import { getTaskProgress, isTaskDone, toPersianDigits } from './taskUtils'
import { STATUS_LABELS } from './labels'
import { projectHref, projectsHref, tasksHref } from './routing'
import { PageHeader } from './components/PageHeader'
import { EmptyState } from './components/EmptyState'
import { TaskListSkeleton } from './components/TaskListSkeleton'
import { PriorityBadge } from './components/PriorityBadge'
import { ProjectStatusBadge } from './components/ProjectStatusBadge'
import { ChevronLeftIcon } from './components/icons'
import type { Category, Task, WorkspaceState } from './types'
import type { Project } from '../shared/projects'

type LoadStatus = 'loading' | 'ready' | 'error'

const todayHeadingFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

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

function daysLate(iso: string): number {
  const start = Date.parse(`${toLocalDateKey(iso)}T00:00:00`)
  const end = Date.parse(`${todayDayKey()}T00:00:00`)
  return Math.max(1, Math.round((end - start) / 86_400_000))
}

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function TaskCards({
  tasks,
  categories,
  overdue,
}: {
  tasks: Task[]
  categories: Category[]
  overdue: boolean
}) {
  const names = new Map(categories.map((category) => [category.id, category.name]))
  return (
    <ul className="today-cards">
      {tasks.map((task) => {
        const progress = getTaskProgress(task)
        const categoryName = task.categoryId ? (names.get(task.categoryId) ?? 'بدون دسته') : 'بدون دسته'
        return (
          <li key={task.id}>
            <a className={`today-card${overdue ? ' is-overdue' : ''}`} href={tasksHref(task.categoryId, task.id)}>
              <span className="today-card-main">
                <span className="today-item-title">{task.title}</span>
                <span className="today-card-meta">
                  <PriorityBadge priority={task.priority} />
                  <span>{categoryName}</span>
                  <span>{STATUS_LABELS[task.status]}</span>
                  <span>{formatScheduledAt(task.scheduledAt)}</span>
                  {overdue && <span className="today-late">{toPersianDigits(daysLate(task.scheduledAt))} روز عقب</span>}
                </span>
                {task.subtasks.length > 0 && (
                  <span className="today-progress">
                    <span className="today-progress-bar" aria-hidden="true">
                      <span style={{ width: `${progress.percent}%` }} />
                    </span>
                    <span>
                      {toPersianDigits(progress.completed)} از {toPersianDigits(progress.total)} زیرتسک
                    </span>
                  </span>
                )}
              </span>
              <span className="today-card-go">
                باز کردن
                <ChevronLeftIcon size={16} />
              </span>
            </a>
          </li>
        )
      })}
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
          {status === 'ready' && (
            <>
              <div className="today-hero">
                <div>
                  <p className="today-kicker">{todayHeadingFormat.format(new Date())}</p>
                  <h2>کارهای پیش رو</h2>
                </div>
                <div className="today-hero-links">
                  <a className="button button-secondary button-small" href={tasksHref()}>
                    همه تسک‌ها
                  </a>
                  <a className="button button-secondary button-small" href={projectsHref()}>
                    همه پروژه‌ها
                  </a>
                </div>
              </div>

              <div className="today-summary">
                <button
                  type="button"
                  className="today-stat today-stat-overdue"
                  onClick={() => scrollToSection('today-overdue')}
                  disabled={groups.overdue.length === 0}
                >
                  <strong>{toPersianDigits(groups.overdue.length)}</strong>
                  <span>عقب‌افتاده</span>
                </button>
                <button
                  type="button"
                  className="today-stat today-stat-today"
                  onClick={() => scrollToSection('today-due')}
                  disabled={groups.today.length === 0}
                >
                  <strong>{toPersianDigits(groups.today.length)}</strong>
                  <span>تسک امروز</span>
                </button>
                <button
                  type="button"
                  className="today-stat today-stat-projects"
                  onClick={() => scrollToSection('today-projects')}
                  disabled={activeProjects.length === 0}
                >
                  <strong>{toPersianDigits(activeProjects.length)}</strong>
                  <span>پروژه در حال اجرا</span>
                </button>
              </div>

              {empty && (
                <EmptyState
                  title="برای امروز کاری نمانده"
                  message="تسک عقب‌افتاده یا امروز، و پروژه در حال اجرا، اینجا دیده می‌شود."
                />
              )}

              {!empty && (
                <div className="today-sections">
                  {groups.overdue.length > 0 && (
                    <section className="today-section" id="today-overdue">
                      <div className="today-section-head">
                        <h2>عقب‌افتاده</h2>
                        <span>{toPersianDigits(groups.overdue.length)} مورد</span>
                      </div>
                      <TaskCards tasks={groups.overdue} categories={categories} overdue />
                    </section>
                  )}
                  {groups.today.length > 0 && (
                    <section className="today-section" id="today-due">
                      <div className="today-section-head">
                        <h2>تسک‌های امروز</h2>
                        <span>{toPersianDigits(groups.today.length)} مورد</span>
                      </div>
                      <TaskCards tasks={groups.today} categories={categories} overdue={false} />
                    </section>
                  )}
                  {activeProjects.length > 0 && (
                    <section className="today-section" id="today-projects">
                      <div className="today-section-head">
                        <h2>پروژه‌های در حال اجرا</h2>
                        <span>{toPersianDigits(activeProjects.length)} مورد</span>
                      </div>
                      <ul className="today-cards">
                        {activeProjects.map((project) => (
                          <li key={project.id}>
                            <a className="today-card today-project-card" href={projectHref(project.id)}>
                              <span className="today-project-cover" aria-hidden="true">
                                {project.cover ? <img src={project.cover} alt="" /> : project.name.slice(0, 1)}
                              </span>
                              <span className="today-card-main">
                                <span className="today-item-title">{project.name}</span>
                                <span className="today-card-meta">
                                  <ProjectStatusBadge status={project.status} />
                                  {project.versionLabel && <span>{project.versionLabel}</span>}
                                  {project.clientName && <span>{project.clientName}</span>}
                                </span>
                                {project.description && <span className="today-project-desc">{project.description}</span>}
                              </span>
                              <span className="today-card-go">
                                باز کردن
                                <ChevronLeftIcon size={16} />
                              </span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  )
}
