import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api'
import type { Task, TaskDraft, TaskStatus } from './types'
import { TASK_PAGE_SIZE } from './types'
import { isTaskDone } from './taskUtils'
import { useWorkspace, LOAD_ERROR_MESSAGE } from './hooks/useWorkspace'
import { useSession } from './components/SessionGate'
import { useTheme } from './hooks/useTheme'
import { buildExcelFile, buildJsonFile, downloadFile, exportFileName } from './exportFiles'
import { Header } from './components/Header'
import { SearchBar } from './components/SearchBar'
import { CategoryBar } from './components/CategoryBar'
import { StatusFilter } from './components/StatusFilter'
import { DateFilter } from './components/DateFilter'
import { CompletionViewSwitch, type CompletionView } from './components/CompletionViewSwitch'
import { ExpandControls } from './components/ExpandControls'
import { ExportMenu, type ExportFormat } from './components/ExportMenu'
import { CategoryManagerModal } from './components/CategoryManagerModal'
import { TaskItem } from './components/TaskItem'
import { TaskFormModal } from './components/TaskFormModal'
import { TaskListSkeleton } from './components/TaskListSkeleton'
import { Pagination } from './components/Pagination'
import { EmptyState } from './components/EmptyState'
import { PlusIcon, XIcon } from './components/icons'
import { getHashCategory, getHashTask, projectHref, projectsNewHref, replaceHashCategory } from './routing'
import type { Project } from '../shared/projects'

const NO_STATUS_COUNTS: Record<TaskStatus, number> = {
  not_started: 0,
  prompt_provided: 0,
  completed: 0,
  backlog: 0,
}
const EXPORT_ERROR_MESSAGE = 'خروجی ساخته نشد. اتصال را بررسی کن و دوباره تلاش کن.'
const NO_PROGRESS = { completed: 0, total: 0, percent: 0 }
/** Waits after the last keystroke before searching. */
const SEARCH_DELAY_MS = 300

export default function App() {
  const { theme, toggleTheme } = useTheme()
  const { logout } = useSession()
  const workspace = useWorkspace()
  const {
    status,
    listStatus,
    categories,
    stats,
    allTasks,
    filters,
    setFilters,
    page,
    setPage,
    actionError,
    dismissActionError,
  } = workspace

  const [searchText, setSearchText] = useState('')
  /** Default: hide completed tasks. Toggling only filters local data — no refetch. */
  const [completionView, setCompletionView] = useState<CompletionView>('incomplete')
  /** Open task cards. Kept here so "expand all" can open or close every visible card. */
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set())
  /** `null` = modal closed; `{ task: null }` = creating; otherwise editing. */
  const [taskModal, setTaskModal] = useState<{ task: Task | null } | null>(null)
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  // Search runs after the user stops typing, so each keystroke does not reach the server.
  // Only a real change is applied: setFilters resets the page, so it must not run on mount or on a page change.
  useEffect(() => {
    const query = searchText.trim()
    if (query === filters.query) return
    const timer = window.setTimeout(() => setFilters({ query }), SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [searchText, filters.query, setFilters])

  const [linkedProjects, setLinkedProjects] = useState<Project[] | null>(null)
  const focusedTask = useRef<string | null>(null)

  // Open the category named in the address, e.g. when coming from a project page.
  useEffect(() => {
    const apply = () => {
      const categoryId = getHashCategory()
      if (categoryId !== filters.categoryId) setFilters({ categoryId })
    }
    apply()
    window.addEventListener('hashchange', apply)
    window.addEventListener('popstate', apply)
    return () => {
      window.removeEventListener('hashchange', apply)
      window.removeEventListener('popstate', apply)
    }
  }, [])

  useEffect(() => {
    const categoryId = filters.categoryId
    if (!categoryId) {
      setLinkedProjects(null)
      return
    }
    let cancelled = false
    setLinkedProjects(null)
    api.projects
      .list(categoryId)
      .then((items) => {
        if (!cancelled) setLinkedProjects(items)
      })
      .catch(() => {
        if (!cancelled) setLinkedProjects(null)
      })
    return () => {
      cancelled = true
    }
  }, [filters.categoryId])

  const selectCategory = (categoryId: string | null) => {
    setFilters({ categoryId })
    replaceHashCategory('/', categoryId)
  }

  const activeCategory = categories.find((category) => category.id === filters.categoryId) ?? null
  const counts = stats?.byCategory ?? {}

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  )

  /** Full fetched list, then completion view — paging is applied after this. */
  const filteredTasks = useMemo(
    () => (completionView === 'all' ? allTasks : allTasks.filter((task) => !isTaskDone(task))),
    [allTasks, completionView],
  )

  const total = filteredTasks.length
  const pageCount = Math.max(1, Math.ceil(total / TASK_PAGE_SIZE))
  const safePage = Math.min(page, pageCount)

  const visibleTasks = useMemo(() => {
    const start = (safePage - 1) * TASK_PAGE_SIZE
    return filteredTasks.slice(start, start + TASK_PAGE_SIZE)
  }, [filteredTasks, safePage])

  // If completion view shrinks the list, keep the page in range without refetching.
  useEffect(() => {
    if (page !== safePage) setPage(safePage)
  }, [page, safePage, setPage])

  const openVisibleCount = visibleTasks.filter((task) => expandedIds.has(task.id)).length

  const setTaskExpanded = (taskId: string, expanded: boolean) =>
    setExpandedIds((prev) => {
      if (prev.has(taskId) === expanded) return prev
      const next = new Set(prev)
      if (expanded) next.add(taskId)
      else next.delete(taskId)
      return next
    })

  const setAllVisibleExpanded = (expanded: boolean) =>
    setExpandedIds((prev) => {
      const next = new Set(prev)
      for (const task of visibleTasks) {
        if (expanded) next.add(task.id)
        else next.delete(task.id)
      }
      return next
    })

  // Coming from Today: land on that task's page, open it, and scroll it into view.
  useEffect(() => {
    const taskId = getHashTask()
    if (!taskId) {
      focusedTask.current = null
      return
    }
    if (listStatus !== 'ready' || focusedTask.current === taskId) return
    const index = filteredTasks.findIndex((task) => task.id === taskId)
    if (index < 0) return
    const nextPage = Math.floor(index / TASK_PAGE_SIZE) + 1
    if (safePage !== nextPage) {
      setPage(nextPage)
      return
    }
    if (!visibleTasks.some((task) => task.id === taskId)) return
    focusedTask.current = taskId
    setExpandedIds((prev) => {
      if (prev.has(taskId)) return prev
      const next = new Set(prev)
      next.add(taskId)
      return next
    })
    const timer = window.setTimeout(() => {
      const node = document.getElementById(`task-${taskId}`)
      if (!node) return
      node.classList.add('is-targeted')
      node.scrollIntoView({ block: 'center', behavior: 'smooth' })
      window.setTimeout(() => node.classList.remove('is-targeted'), 2200)
    }, 40)
    return () => window.clearTimeout(timer)
  }, [filteredTasks, listStatus, safePage, setPage, visibleTasks])

  const handleCompletionViewChange = (next: CompletionView) => {
    setCompletionView(next)
    setPage(1)
  }

  const closeTaskModal = () => setTaskModal(null)

  const handleTaskSubmit = async (draft: TaskDraft): Promise<boolean> => {
    const ok = taskModal?.task
      ? await workspace.updateTask(taskModal.task.id, draft)
      : await workspace.createTask(draft)
    if (ok) closeTaskModal()
    return ok
  }

  const handleExport = async (format: ExportFormat) => {
    setExporting(true)
    setExportError(null)
    try {
      const data = await api.exportData(filters.categoryId)
      const blob = format === 'json' ? buildJsonFile(data) : buildExcelFile(data)
      downloadFile(blob, exportFileName(activeCategory?.name ?? 'all', format))
    } catch {
      setExportError(EXPORT_ERROR_MESSAGE)
    } finally {
      setExporting(false)
    }
  }

  const hasDateRange = filters.from !== '' || filters.to !== ''

  const renderContent = () => {
    if (status === 'error') {
      return (
        <EmptyState title="بارگذاری تسک‌ها انجام نشد" message={`${LOAD_ERROR_MESSAGE} سرور را بررسی کن و دوباره تلاش کن.`}>
          <button type="button" className="button button-secondary" onClick={() => void workspace.reload()}>
            تلاش دوباره
          </button>
        </EmptyState>
      )
    }
    if (status === 'loading' || listStatus === 'loading') {
      return <TaskListSkeleton />
    }
    if (listStatus === 'error') {
      return (
        <EmptyState title="این صفحه بارگذاری نشد" message={`${LOAD_ERROR_MESSAGE} دوباره تلاش کن.`}>
          <button type="button" className="button button-secondary" onClick={() => void workspace.reload()}>
            تلاش دوباره
          </button>
        </EmptyState>
      )
    }
    if (!stats || stats.total === 0) {
      return <EmptyState title="هنوز تسکی ثبت نکردی" message="برای شروع، اولین تسک را ایجاد کن." />
    }
    if (allTasks.length === 0) {
      if (filters.query !== '') {
        return (
          <EmptyState
            title="تسکی یافت نشد"
            message={`عبارت «${filters.query}» نتیجه‌ای نداشت؛ عبارت دیگری را جستجو کن.`}
          />
        )
      }
      if (filters.status !== null || hasDateRange) {
        return (
          <EmptyState
            title="تسکی با این فیلترها نیست"
            message="وضعیت یا بازه‌ی تاریخ را تغییر بده، یا فیلترها را پاک کن."
          />
        )
      }
      return (
        <EmptyState
          title="در این دسته تسکی نیست"
          message="برای افزودن تسک به این دسته، روی «افزودن تسک» بزن."
        />
      )
    }
    if (filteredTasks.length === 0) {
      return (
        <EmptyState
          title="تسک تکمیل‌نشده‌ای نیست"
          message="همهٔ تسک‌ها تکمیل شده‌اند. برای دیدن آن‌ها «همه» را انتخاب کن."
        />
      )
    }
    return (
      <>
        <ul className="task-list">
          {visibleTasks.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              category={task.categoryId ? categoryById.get(task.categoryId) : undefined}
              expanded={expandedIds.has(task.id)}
              onExpandedChange={(expanded) => setTaskExpanded(task.id, expanded)}
              onStatusChange={(next) => workspace.updateTask(task.id, { status: next })}
              onToggleFavorite={(favorite) => workspace.updateTask(task.id, { favorite })}
              onEdit={() => setTaskModal({ task })}
              onDelete={() => workspace.deleteTask(task.id)}
              onAddPrompt={(title, content) => workspace.createPrompt(task.id, { title, content })}
              onUpdatePrompt={(promptId, title, content) => workspace.updatePrompt(promptId, { title, content })}
              onSetPromptExecuted={(promptId, executed) => workspace.setPromptExecuted(promptId, executed)}
              onDeletePrompt={(promptId) => workspace.deletePrompt(promptId)}
              onAddSubtask={(title) => workspace.createSubtask(task.id, title)}
              onToggleSubtask={(subtaskId, completed) => workspace.updateSubtask(subtaskId, { completed })}
              onEditSubtask={(subtaskId, title) => workspace.updateSubtask(subtaskId, { title })}
              onDeleteSubtask={(subtaskId) => workspace.deleteSubtask(subtaskId)}
            />
          ))}
        </ul>
        <Pagination page={safePage} pageCount={pageCount} total={total} onChange={setPage} />
      </>
    )
  }

  return (
    <div className="app">
      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        progress={stats?.progress ?? NO_PROGRESS}
        onRefresh={() => void workspace.refresh()}
        refreshing={workspace.refreshing}
        onLogout={logout}
      />

      <main className="app-main">
        {status === 'ready' && (
          <CategoryBar
            categories={categories}
            counts={counts}
            total={stats?.total ?? 0}
            activeId={filters.categoryId}
            onSelect={selectCategory}
            onManage={() => setCategoryManagerOpen(true)}
            onReorder={(ids) => workspace.reorderCategories(ids)}
          />
        )}

        <div className="app-content">
          {status === 'ready' && (
            <>
              <div className="toolbar">
                <SearchBar value={searchText} onChange={setSearchText} />
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => setTaskModal({ task: null })}
                >
                  <PlusIcon size={16} />
                  <span>افزودن تسک</span>
                </button>
              </div>

              <div className="filter-bar">
                <StatusFilter
                  counts={stats?.byStatus ?? NO_STATUS_COUNTS}
                  total={stats?.total ?? 0}
                  activeStatus={filters.status}
                  onSelect={(next) => setFilters({ status: next })}
                />
                <DateFilter
                  value={{ from: filters.from, to: filters.to }}
                  onChange={(range) => setFilters({ from: range.from, to: range.to })}
                />
                <CompletionViewSwitch value={completionView} onChange={handleCompletionViewChange} />
                <ExpandControls
                  count={visibleTasks.length}
                  openCount={openVisibleCount}
                  onExpandAll={() => setAllVisibleExpanded(true)}
                  onCollapseAll={() => setAllVisibleExpanded(false)}
                />
                <ExportMenu
                  scopeName={activeCategory?.name ?? null}
                  busy={exporting}
                  onExport={(format) => void handleExport(format)}
                />
              </div>
            </>
          )}

          {status === 'ready' && activeCategory && linkedProjects && linkedProjects.length > 0 && (
            <div className="task-project-links">
              <span className="task-project-links-label">
                {linkedProjects.length === 1 ? 'پروژه این دسته:' : 'پروژه‌های این دسته:'}
              </span>
              {linkedProjects.map((project) => (
                <a key={project.id} className="task-project-link" href={projectHref(project.id)}>
                  <span>{project.name}</span>
                  {project.versionLabel && <span className="project-version">{project.versionLabel}</span>}
                  {project.agents.length > 0 && (
                    <span className="project-agent" dir="ltr">
                      {project.agents.join(' · ')}
                    </span>
                  )}
                </a>
              ))}
            </div>
          )}

          {status === 'ready' && activeCategory && linkedProjects && linkedProjects.length === 0 && (
            <div className="task-project-links task-project-missing">
              <span className="task-project-links-label">این دسته هنوز پروژه ندارد.</span>
              <a className="button button-secondary button-small" href={projectsNewHref(activeCategory.id)}>
                <PlusIcon size={14} />
                افزودن پروژه برای این دسته
              </a>
            </div>
          )}

          {actionError && (
            <div className="error-banner" role="alert">
              <span>{actionError}</span>
              <button
                type="button"
                className="icon-button icon-button-small"
                onClick={dismissActionError}
                aria-label="بستن پیام"
              >
                <XIcon size={14} />
              </button>
            </div>
          )}

          {exportError && (
            <div className="error-banner" role="alert">
              <span>{exportError}</span>
              <button
                type="button"
                className="icon-button icon-button-small"
                onClick={() => setExportError(null)}
                aria-label="بستن پیام"
              >
                <XIcon size={14} />
              </button>
            </div>
          )}

          {renderContent()}
        </div>
      </main>

      {taskModal && (
        <TaskFormModal
          task={taskModal.task}
          categories={categories}
          defaultCategoryId={filters.categoryId}
          onClose={closeTaskModal}
          onSubmit={handleTaskSubmit}
        />
      )}

      {categoryManagerOpen && (
        <CategoryManagerModal
          categories={categories}
          counts={counts}
          onClose={() => setCategoryManagerOpen(false)}
          onCreate={workspace.createCategory}
          onUpdate={workspace.updateCategory}
          onDelete={async (id) => {
            const ok = await workspace.deleteCategory(id)
            if (ok && filters.categoryId === id) replaceHashCategory('/', null)
            return ok
          }}
        />
      )}
    </div>
  )
}
