import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Project, ProjectDraft, ProjectStatus } from '../shared/projects'
import { api } from './api'
import { CACHE_KEYS, peekCache, writeCache } from './dataCache'
import type { Category, WorkspaceState } from './types'
import { pickCategoryColor } from './categoryColors'
import { useSession } from './components/SessionGate'
import { useTheme } from './hooks/useTheme'
import { getHashCategory, getProjectId, marketingHref, projectHref, projectsHref, replaceHashCategory, tasksHref } from './routing'
import { downloadFile } from './exportFiles'
import { toPersianDigits } from './taskUtils'
import { PROJECT_STATUS_OPTIONS } from './projectLabels'
import { CategoryBar } from './components/CategoryBar'
import { CategoryManagerModal } from './components/CategoryManagerModal'
import { EmptyState } from './components/EmptyState'
import { ProjectCard } from './components/ProjectCard'
import { ProjectDetail } from './components/ProjectDetail'
import { ProjectFormModal } from './components/ProjectFormModal'
import { SearchBar } from './components/SearchBar'
import { TaskListSkeleton } from './components/TaskListSkeleton'
import {
  DownloadIcon,
  LogoutIcon,
  MoonIcon,
  PlusIcon,
  RefreshIcon,
  SpinnerIcon,
  SunIcon,
  XIcon,
} from './components/icons'

type LoadStatus = 'loading' | 'ready' | 'error'

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const update = () => setHash(window.location.hash)
    window.addEventListener('hashchange', update)
    window.addEventListener('popstate', update)
    return () => {
      window.removeEventListener('hashchange', update)
      window.removeEventListener('popstate', update)
    }
  }, [])
  return hash
}

export function ProjectsApp() {
  const { theme, toggleTheme } = useTheme()
  const { logout } = useSession()
  const hash = useHash()
  const projectId = getProjectId(hash)
  const categoryFilter = getHashCategory(hash)

  const cachedProjects = peekCache<Project[]>(CACHE_KEYS.projects)
  const cachedWorkspace = peekCache<WorkspaceState>(CACHE_KEYS.workspace)
  const [status, setStatus] = useState<LoadStatus>(
    cachedProjects && cachedWorkspace ? 'ready' : 'loading',
  )
  const [projects, setProjects] = useState<Project[]>(cachedProjects ?? [])
  const [categories, setCategories] = useState<Category[]>(cachedWorkspace?.categories ?? [])
  const [taskCounts, setTaskCounts] = useState<Record<string, number>>(
    cachedWorkspace?.stats.byCategory ?? {},
  )
  const [refreshing, setRefreshing] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | null>(null)
  const [agentFilter, setAgentFilter] = useState<string | null>(null)
  const [form, setForm] = useState<{ project: Project | null } | null>(null)
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false)
  const [exporting, setExporting] = useState(false)

  const cachedDetail = projectId
    ? (cachedProjects?.find((project) => project.id === projectId) ?? null)
    : null
  const [detail, setDetail] = useState<Project | null>(cachedDetail)
  const [detailStatus, setDetailStatus] = useState<LoadStatus>(cachedDetail ? 'ready' : 'loading')

  const load = useCallback(async (force = false): Promise<boolean> => {
    try {
      const [projectList, workspace] = await Promise.all([
        api.projects.list(null, force),
        api.loadState(force),
      ])
      setProjects(projectList)
      setCategories(workspace.categories)
      setTaskCounts(workspace.stats.byCategory)
      return true
    } catch {
      return false
    }
  }, [])

  useEffect(() => {
    void load().then((ok) => setStatus(ok ? 'ready' : 'error'))
  }, [load])

  useEffect(() => {
    if (!projectId) {
      setDetail(null)
      return
    }
    const fromList = peekCache<Project[]>(CACHE_KEYS.projects)?.find(
      (project) => project.id === projectId,
    )
    if (fromList) {
      setDetail(fromList)
      setDetailStatus('ready')
      return
    }
    let cancelled = false
    setDetailStatus('loading')
    api.projects
      .get(projectId)
      .then((project) => {
        if (cancelled) return
        setDetail(project)
        setDetailStatus('ready')
      })
      .catch(() => {
        if (cancelled) return
        setDetail(null)
        setDetailStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [projectId])

  // If the selected category was deleted, fall back to all projects.
  useEffect(() => {
    if (status !== 'ready' || !categoryFilter) return
    if (!categories.some((category) => category.id === categoryFilter)) {
      replaceHashCategory('/projects', null)
    }
  }, [status, categoryFilter, categories])

  const refresh = async () => {
    setRefreshing(true)
    const ok = await load(true)
    if (projectId) {
      try {
        setDetail(await api.projects.get(projectId, true))
        setDetailStatus('ready')
      } catch {
        setDetailStatus('error')
      }
    }
    setRefreshing(false)
    if (ok) setStatus('ready')
    setError(ok ? null : 'بارگذاری دوباره انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.')
  }

  const projectCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const project of projects) {
      for (const categoryId of project.categoryIds) counts[categoryId] = (counts[categoryId] ?? 0) + 1
    }
    return counts
  }, [projects])

  const agents = useMemo(() => {
    const names = new Map<string, string>()
    for (const project of projects) {
      for (const agent of project.agents) {
        const key = agent.toLocaleLowerCase()
        if (!names.has(key)) names.set(key, agent)
      }
    }
    return [...names.values()]
  }, [projects])

  const categoryProjects = useMemo(
    () =>
      categoryFilter
        ? projects.filter((project) => project.categoryIds.includes(categoryFilter))
        : projects,
    [projects, categoryFilter],
  )

  const statusCounts = useMemo(() => {
    const counts: Record<ProjectStatus, number> = {
      not_started: 0,
      in_progress: 0,
      completed: 0,
      delivered: 0,
    }
    for (const project of categoryProjects) counts[project.status] += 1
    return counts
  }, [categoryProjects])

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return categoryProjects.filter((project) => {
      if (statusFilter && project.status !== statusFilter) return false
      if (agentFilter && !project.agents.some((agent) => agent.toLocaleLowerCase() === agentFilter)) return false
      if (!query) return true
      const haystack = [
        project.name,
        project.description,
        project.versionLabel,
        project.techStack,
        project.clientName,
        project.notes,
        project.localPath,
        ...project.agents,
        ...project.links.flatMap((link) => [link.title, link.url]),
      ]
        .join('\n')
        .toLocaleLowerCase()
      return haystack.includes(query)
    })
  }, [categoryProjects, statusFilter, agentFilter, search])

  const selectCategory = (categoryId: string | null) => {
    if (projectId) {
      window.location.hash = projectsHref(categoryId)
      return
    }
    replaceHashCategory('/projects', categoryId)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  const saveProject = async (draft: ProjectDraft): Promise<boolean> => {
    try {
      if (form?.project) {
        const updated = await api.projects.update(form.project.id, draft)
        setProjects((prev) => {
          const next = [updated, ...prev.filter((item) => item.id !== updated.id)]
          writeCache(CACHE_KEYS.projects, next)
          return next
        })
        if (detail?.id === updated.id) setDetail(updated)
        setForm(null)
      } else {
        const created = await api.projects.create(draft)
        setProjects((prev) => {
          const next = [created, ...prev]
          writeCache(CACHE_KEYS.projects, next)
          return next
        })
        setForm(null)
        window.location.hash = projectHref(created.id)
      }
      return true
    } catch {
      return false
    }
  }

  const deleteProject = async (id: string): Promise<boolean> => {
    try {
      await api.projects.remove(id)
      setProjects((prev) => {
        const next = prev.filter((item) => item.id !== id)
        writeCache(CACHE_KEYS.projects, next)
        return next
      })
      window.location.hash = projectsHref(categoryFilter)
      return true
    } catch {
      setError('حذف پروژه انجام نشد. دوباره تلاش کن.')
      return false
    }
  }

  const runCategoryAction = async (action: () => Promise<void>): Promise<boolean> => {
    try {
      await action()
      return true
    } catch {
      setError('ذخیره تغییرات دسته انجام نشد. دوباره تلاش کن.')
      return false
    }
  }

  const exportBackup = async () => {
    setExporting(true)
    try {
      const data = await api.projects.exportData()
      downloadFile(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
        `projects-${new Date().toISOString().slice(0, 10)}.json`,
      )
    } catch {
      setError('خروجی پروژه‌ها ساخته نشد. دوباره تلاش کن.')
    } finally {
      setExporting(false)
    }
  }

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await logout()
    } finally {
      setLoggingOut(false)
    }
  }

  const activeCategory = categories.find((category) => category.id === categoryFilter) ?? null

  const renderList = () => {
    if (status === 'loading') return <TaskListSkeleton />
    if (status === 'error') {
      return (
        <EmptyState title="بارگذاری پروژه‌ها انجام نشد" message="اتصال را بررسی کن و دوباره تلاش کن.">
          <button type="button" className="button button-secondary" onClick={() => void refresh()}>
            تلاش دوباره
          </button>
        </EmptyState>
      )
    }
    if (projects.length === 0) {
      return (
        <EmptyState
          title="هنوز پروژه‌ای ثبت نکردی"
          message="اطلاعات پروژه، لینک‌ها، تصویر کاور و اتصال به دسته‌بندی‌ها را اینجا ثبت کن."
        >
          <button type="button" className="button button-primary" onClick={() => setForm({ project: null })}>
            <PlusIcon size={16} />
            افزودن پروژه
          </button>
        </EmptyState>
      )
    }
    if (visible.length === 0) {
      return (
        <EmptyState
          title={activeCategory && categoryProjects.length === 0 ? `برای «${activeCategory.name}» پروژه‌ای نیست` : 'پروژه‌ای با این فیلترها نیست'}
          message={
            activeCategory && categoryProjects.length === 0
              ? 'می‌توانی پروژه جدیدی بسازی و آن را به این دسته وصل کنی.'
              : 'فیلترها یا عبارت جستجو را تغییر بده.'
          }
        >
          {activeCategory && categoryProjects.length === 0 && (
            <button type="button" className="button button-primary" onClick={() => setForm({ project: null })}>
              <PlusIcon size={16} />
              افزودن پروژه
            </button>
          )}
        </EmptyState>
      )
    }
    return (
      <ul className="project-grid">
        {visible.map((project) => (
          <ProjectCard key={project.id} project={project} categories={categories} />
        ))}
      </ul>
    )
  }

  const renderDetail = () => {
    if (detailStatus === 'loading') return <TaskListSkeleton />
    if (detailStatus === 'error' || !detail) {
      return (
        <EmptyState title="پروژه پیدا نشد" message="ممکن است این پروژه حذف شده باشد.">
          <a className="button button-secondary" href={projectsHref()}>
            بازگشت به پروژه‌ها
          </a>
        </EmptyState>
      )
    }
    return (
      <ProjectDetail
        key={detail.id}
        project={detail}
        categories={categories}
        related={projects}
        onEdit={() => setForm({ project: detail })}
        onDelete={() => deleteProject(detail.id)}
      />
    )
  }

  return (
    <div className="app projects-app">
      <header className="site-nav">
        <div className="site-nav-inner">
          <div className="site-nav-brand">
            <h1 className="site-nav-title">پروژه‌ها</h1>
            <nav className="site-nav-links" aria-label="بخش‌ها">
              <a href={tasksHref()} className="site-nav-link">
                تسک‌ها
              </a>
              <a href={projectsHref()} className="site-nav-link is-active" aria-current="page">
                پروژه‌ها
              </a>
              <a href={marketingHref()} className="site-nav-link">
                مارکتینگ
              </a>
            </nav>
          </div>
          <div className="site-nav-actions">
            <button
              type="button"
              className={`icon-button${refreshing ? ' is-spinning' : ''}`}
              onClick={() => void refresh()}
              disabled={refreshing || loggingOut}
              aria-label="بارگذاری دوباره اطلاعات"
              title="بارگذاری دوباره اطلاعات"
            >
              <RefreshIcon />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={toggleTheme}
              disabled={loggingOut}
              aria-label={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
            <button
              type="button"
              className="button button-secondary button-small site-nav-logout"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              aria-label="خروج"
            >
              {loggingOut ? <SpinnerIcon size={14} /> : <LogoutIcon size={14} />}
              <span className="site-nav-logout-label">{loggingOut ? 'در حال خروج…' : 'خروج'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        {status === 'ready' && (
          <CategoryBar
            categories={categories}
            counts={projectCounts}
            total={projects.length}
            activeId={categoryFilter}
            onSelect={selectCategory}
            onManage={() => setCategoryManagerOpen(true)}
            onReorder={(ids) => {
              const byId = new Map(categories.map((category) => [category.id, category]))
              setCategories(ids.flatMap((id) => (byId.get(id) ? [byId.get(id)!] : [])))
              void runCategoryAction(async () => {
                setCategories(await api.reorderCategories(ids))
              }).then((ok) => {
                if (!ok) void load()
              })
            }}
          />
        )}

        <div className="app-content">
          {!projectId && status === 'ready' && (
            <>
              <div className="toolbar">
                <SearchBar
                  value={search}
                  onChange={setSearch}
                  placeholder="جستجوی پروژه‌ها..."
                  label="جستجوی پروژه‌ها"
                />
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => void exportBackup()}
                  disabled={exporting || projects.length === 0}
                  title="دریافت نسخه پشتیبان پروژه‌ها"
                >
                  <DownloadIcon size={16} />
                  <span>{exporting ? 'در حال آماده‌سازی…' : 'پشتیبان JSON'}</span>
                </button>
                <button type="button" className="button button-primary" onClick={() => setForm({ project: null })}>
                  <PlusIcon size={16} />
                  <span>افزودن پروژه</span>
                </button>
              </div>

              {projects.length > 0 && (
                <div className="filter-bar project-filter-bar">
                  <div className="project-filter-group" role="group" aria-label="فیلتر وضعیت">
                    <button
                      type="button"
                      className={`project-filter${statusFilter === null ? ' is-active' : ''}`}
                      aria-pressed={statusFilter === null}
                      onClick={() => setStatusFilter(null)}
                    >
                      همه وضعیت‌ها
                      <span>{toPersianDigits(categoryProjects.length)}</span>
                    </button>
                    {PROJECT_STATUS_OPTIONS.map(({ value, label }) => (
                      <button
                        key={value}
                        type="button"
                        className={`project-filter project-status-${value}${statusFilter === value ? ' is-active' : ''}`}
                        aria-pressed={statusFilter === value}
                        onClick={() => setStatusFilter(statusFilter === value ? null : value)}
                      >
                        <span className="status-dot" aria-hidden="true" />
                        {label}
                        <span>{toPersianDigits(statusCounts[value])}</span>
                      </button>
                    ))}
                  </div>
                  {agents.length > 0 && (
                    <div className="project-filter-group" role="group" aria-label="فیلتر ابزار ساخت">
                      {agents.map((agent) => {
                        const key = agent.toLocaleLowerCase()
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`project-filter${agentFilter === key ? ' is-active' : ''}`}
                            aria-pressed={agentFilter === key}
                            onClick={() => setAgentFilter(agentFilter === key ? null : key)}
                            dir="ltr"
                          >
                            {agent}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {error && (
            <div className="error-banner" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="icon-button icon-button-small"
                onClick={() => setError(null)}
                aria-label="بستن پیام"
              >
                <XIcon size={14} />
              </button>
            </div>
          )}

          {projectId ? renderDetail() : renderList()}
        </div>
      </main>

      {form && (
        <ProjectFormModal
          project={form.project}
          categories={categories}
          defaultCategoryId={categoryFilter}
          onClose={() => setForm(null)}
          onSubmit={saveProject}
        />
      )}

      {categoryManagerOpen && (
        <CategoryManagerModal
          categories={categories}
          counts={taskCounts}
          onClose={() => setCategoryManagerOpen(false)}
          onCreate={(name) =>
            runCategoryAction(async () => {
              const color = pickCategoryColor(categories.map((category) => category.color))
              const category = await api.createCategory({ name, color })
              setCategories((prev) => [...prev, category])
            })
          }
          onUpdate={(id, patch) =>
            runCategoryAction(async () => {
              const category = await api.updateCategory(id, patch)
              setCategories((prev) => prev.map((item) => (item.id === id ? category : item)))
            })
          }
          onDelete={(id) =>
            runCategoryAction(async () => {
              await api.deleteCategory(id)
              setCategories((prev) => prev.filter((category) => category.id !== id))
              setProjects(await api.projects.list(null, true))
            })
          }
        />
      )}
    </div>
  )
}
