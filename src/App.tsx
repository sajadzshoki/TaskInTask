import { useMemo, useState } from 'react'
import type { Task, TaskDraft, TaskStatus } from './types'
import { useWorkspace, LOAD_ERROR_MESSAGE } from './hooks/useWorkspace'
import { useSession } from './components/SessionGate'
import { useTheme } from './hooks/useTheme'
import { filterByCategory, filterByStatus, filterTasks, getOverallProgress } from './taskUtils'
import { Header } from './components/Header'
import { SearchBar } from './components/SearchBar'
import { CategoryBar } from './components/CategoryBar'
import { StatusFilter } from './components/StatusFilter'
import { CategoryManagerModal } from './components/CategoryManagerModal'
import { TaskItem } from './components/TaskItem'
import { TaskFormModal } from './components/TaskFormModal'
import { EmptyState } from './components/EmptyState'
import { PlusIcon, XIcon } from './components/icons'

export default function App() {
  const { theme, toggleTheme } = useTheme()
  const { logout } = useSession()
  const workspace = useWorkspace()
  const { status, categories, tasks, actionError, dismissActionError } = workspace

  const [query, setQuery] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<TaskStatus | null>(null)
  /** `null` = modal closed; `{ task: null }` = creating; otherwise editing. */
  const [taskModal, setTaskModal] = useState<{ task: Task | null } | null>(null)
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false)

  // If the selected category was deleted, fall back to "All".
  const activeCategoryId = categories.some((c) => c.id === selectedCategoryId)
    ? selectedCategoryId
    : null

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  )
  const visibleTasks = useMemo(
    () => filterTasks(filterByStatus(filterByCategory(tasks, activeCategoryId), statusFilter), query),
    [tasks, activeCategoryId, statusFilter, query],
  )
  const overallProgress = useMemo(() => getOverallProgress(tasks), [tasks])

  const closeTaskModal = () => setTaskModal(null)

  const handleTaskSubmit = async (draft: TaskDraft): Promise<boolean> => {
    const ok = taskModal?.task
      ? await workspace.updateTask(taskModal.task.id, draft)
      : await workspace.createTask(draft)
    if (ok) closeTaskModal()
    return ok
  }

  const renderContent = () => {
    if (status === 'loading') {
      return <EmptyState title="در حال بارگذاری…" />
    }
    if (status === 'error') {
      return (
        <EmptyState title="بارگذاری تسک‌ها انجام نشد" message={`${LOAD_ERROR_MESSAGE} سرور را بررسی کن و دوباره تلاش کن.`}>
          <button type="button" className="button button-secondary" onClick={() => void workspace.reload()}>
            تلاش دوباره
          </button>
        </EmptyState>
      )
    }
    if (tasks.length === 0) {
      return (
        <EmptyState
          title="هنوز تسکی ثبت نکردی"
          message="برای شروع، اولین تسک را ایجاد کن."
        />
      )
    }
    if (visibleTasks.length === 0) {
      if (query.trim() !== '') {
        return (
          <EmptyState
            title="تسکی یافت نشد"
            message={`عبارت «${query}» نتیجه‌ای نداشت؛ عبارت دیگری را جستجو کن.`}
          />
        )
      }
      return statusFilter !== null ? (
        <EmptyState
          title="تسکی با این وضعیت نیست"
          message="وضعیت دیگری را انتخاب کن یا فیلتر وضعیت را برداز."
        />
      ) : (
        <EmptyState
          title="در این دسته تسکی نیست"
          message="برای افزودن تسک به این دسته، روی «افزودن تسک» بزن."
        />
      )
    }
    return (
      <ul className="task-list">
        {visibleTasks.map((task) => (
          <TaskItem
            key={task.id}
            task={task}
            category={task.categoryId ? categoryById.get(task.categoryId) : undefined}
            onStatusChange={(next) => void workspace.updateTask(task.id, { status: next })}
            onEdit={() => setTaskModal({ task })}
            onDelete={() => void workspace.deleteTask(task.id)}
            onAddPrompt={(title, content) => workspace.createPrompt(task.id, { title, content })}
            onUpdatePrompt={(promptId, title, content) =>
              workspace.updatePrompt(task.id, promptId, { title, content })
            }
            onSetPromptExecuted={(promptId, executed) =>
              void workspace.setPromptExecuted(task.id, promptId, executed)
            }
            onDeletePrompt={(promptId) => void workspace.deletePrompt(task.id, promptId)}
            onAddSubtask={(title) => void workspace.createSubtask(task.id, title)}
            onToggleSubtask={(subtaskId, completed) =>
              void workspace.updateSubtask(task.id, subtaskId, { completed })
            }
            onEditSubtask={(subtaskId, title) => void workspace.updateSubtask(task.id, subtaskId, { title })}
            onDeleteSubtask={(subtaskId) => void workspace.deleteSubtask(task.id, subtaskId)}
          />
        ))}
      </ul>
    )
  }

  return (
    <div className="app">
      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        progress={overallProgress}
        onRefresh={() => void workspace.refresh()}
        refreshing={workspace.refreshing}
        onLogout={() => void logout()}
      />

      <main className="app-main">
        {status === 'ready' && (
          <>
            <div className="toolbar">
              <SearchBar value={query} onChange={setQuery} />
              <button
                type="button"
                className="button button-primary"
                onClick={() => setTaskModal({ task: null })}
              >
                <PlusIcon size={16} />
                <span>افزودن تسک</span>
              </button>
            </div>

            <CategoryBar
              categories={categories}
              tasks={tasks}
              activeId={activeCategoryId}
              onSelect={setSelectedCategoryId}
              onManage={() => setCategoryManagerOpen(true)}
            />

            <StatusFilter tasks={tasks} activeStatus={statusFilter} onSelect={setStatusFilter} />
          </>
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

        {renderContent()}
      </main>

      {taskModal && (
        <TaskFormModal
          task={taskModal.task}
          categories={categories}
          defaultCategoryId={activeCategoryId}
          onClose={closeTaskModal}
          onSubmit={handleTaskSubmit}
        />
      )}

      {categoryManagerOpen && (
        <CategoryManagerModal
          categories={categories}
          tasks={tasks}
          onClose={() => setCategoryManagerOpen(false)}
          onCreate={workspace.createCategory}
          onUpdate={workspace.updateCategory}
          onDelete={workspace.deleteCategory}
        />
      )}
    </div>
  )
}
