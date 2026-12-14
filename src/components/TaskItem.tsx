import { useState, type CSSProperties, type MouseEvent } from 'react'
import { MAX_SUBTASK_TITLE_LENGTH, type Category, type Task, type TaskStatus } from '../types'
import { formatScheduledAt } from '../dateUtils'
import { getTaskProgress, isTaskDone } from '../taskUtils'
import { PriorityBadge } from './PriorityBadge'
import { ProgressBar } from './ProgressBar'
import { PromptList } from './PromptList'
import { StatusSelect } from './StatusSelect'
import { SubtaskItem } from './SubtaskItem'
import { CalendarIcon, ChevronDownIcon, EditIcon, PlusIcon, StarIcon, TrashIcon } from './icons'

interface TaskItemProps {
  task: Task
  category: Category | undefined
  /** Open state is owned by the list, so the "expand all" controls can change it. */
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  onStatusChange: (status: TaskStatus) => void
  onToggleFavorite: (favorite: boolean) => void
  onEdit: () => void
  onDelete: () => void
  onAddPrompt: (title: string, content: string) => Promise<boolean>
  onUpdatePrompt: (promptId: string, title: string, content: string) => Promise<boolean>
  onSetPromptExecuted: (promptId: string, executed: boolean) => void
  onDeletePrompt: (promptId: string) => void
  onAddSubtask: (title: string) => void
  onToggleSubtask: (subtaskId: string, completed: boolean) => void
  onEditSubtask: (subtaskId: string, title: string) => void
  onDeleteSubtask: (subtaskId: string) => void
}

export function TaskItem({
  task,
  category,
  expanded,
  onExpandedChange,
  onStatusChange,
  onToggleFavorite,
  onEdit,
  onDelete,
  onAddPrompt,
  onUpdatePrompt,
  onSetPromptExecuted,
  onDeletePrompt,
  onAddSubtask,
  onToggleSubtask,
  onEditSubtask,
  onDeleteSubtask,
}: TaskItemProps) {
  const [newSubtask, setNewSubtask] = useState('')
  const progress = getTaskProgress(task)
  const done = isTaskDone(task)

  /** Clicking the card's empty space or text toggles the details. Controls and the open panel are excluded. */
  const handleCardClick = (event: MouseEvent<HTMLLIElement>) => {
    const target = event.target as Element
    if (target.closest('button, a, input, select, textarea, label, .status-control, .task-details')) return
    // Don't collapse while the user is selecting text.
    if (window.getSelection()?.toString()) return
    onExpandedChange(!expanded)
  }

  const submitNewSubtask = () => {
    const title = newSubtask.trim()
    if (!title) return
    onAddSubtask(title)
    setNewSubtask('')
    onExpandedChange(true)
  }

  const classes = [
    'task-item',
    done && 'task-done',
    expanded && 'is-expanded',
    task.favorite && 'is-favorite',
  ].filter(Boolean)

  return (
    <li className={classes.join(' ')} onClick={handleCardClick}>
      <div className="task-main">
        <div className="task-content">
          <div className="task-head">
            <span className="task-title">{task.title}</span>
            <div className="task-tags">
              <PriorityBadge priority={task.priority} />
              {category && (
                <span className="category-tag" style={{ '--chip-color': category.color } as CSSProperties}>
                  <span className="chip-dot" aria-hidden="true" />
                  {category.name}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="item-actions">
          <button
            type="button"
            className={`icon-button icon-button-small favorite-button${task.favorite ? ' is-favorite' : ''}`}
            onClick={() => onToggleFavorite(!task.favorite)}
            aria-label={
              task.favorite
                ? `حذف «${task.title}» از موارد مورد علاقه`
                : `افزودن «${task.title}» به موارد مورد علاقه`
            }
          >
            <StarIcon size={15} filled={task.favorite} />
          </button>
          <button
            type="button"
            className="icon-button icon-button-small"
            onClick={onEdit}
            aria-label={`ویرایش تسک «${task.title}»`}
          >
            <EditIcon size={14} />
          </button>
          <button
            type="button"
            className="icon-button icon-button-small icon-button-danger"
            onClick={onDelete}
            aria-label={`حذف تسک «${task.title}»`}
          >
            <TrashIcon size={14} />
          </button>
          <button
            type="button"
            className={`icon-button icon-button-small chevron${expanded ? ' chevron-open' : ''}`}
            onClick={() => onExpandedChange(!expanded)}
            aria-expanded={expanded}
            aria-label={expanded ? 'پنهان کردن جزئیات' : 'نمایش جزئیات'}
          >
            <ChevronDownIcon size={16} />
          </button>
        </div>
      </div>

      {/* Full card width: status on the right, date + progress on the far left. */}
      <div className="task-footer">
        <StatusSelect value={task.status} taskTitle={task.title} onChange={onStatusChange} />
        <div className="task-footer-meta">
          <ProgressBar percent={progress.percent} completed={progress.completed} total={progress.total} />
          <time className="task-date" dateTime={task.scheduledAt}>
            <CalendarIcon size={13} />
            <span>{formatScheduledAt(task.scheduledAt)}</span>
          </time>
        </div>
      </div>

      {/* Kept mounted while collapsed so an unsaved prompt draft is not lost. */}
      <div className={`task-details${expanded ? ' is-open' : ''}`} inert={!expanded}>
        <div className="task-details-inner">
          {task.description ? (
            <p className="task-description">{task.description}</p>
          ) : (
            <p className="task-description task-description-empty">بدون توضیحات</p>
          )}

          <p className="subsection-title">زیرتسک‌ها</p>
          {task.subtasks.length > 0 && (
            <ul className="subtask-list">
              {task.subtasks.map((subtask) => (
                <SubtaskItem
                  key={subtask.id}
                  subtask={subtask}
                  onToggle={() => onToggleSubtask(subtask.id, !subtask.completed)}
                  onEdit={(title) => onEditSubtask(subtask.id, title)}
                  onDelete={() => onDeleteSubtask(subtask.id)}
                />
              ))}
            </ul>
          )}

          <div className="subtask-add">
            <PlusIcon size={14} />
            <input
              type="text"
              placeholder="افزودن زیرتسک..."
              value={newSubtask}
              maxLength={MAX_SUBTASK_TITLE_LENGTH}
              onChange={(event) => setNewSubtask(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitNewSubtask()
              }}
              aria-label={`افزودن زیرتسک به «${task.title}»`}
            />
            <button type="button" className="button button-small" onClick={submitNewSubtask} disabled={newSubtask.trim() === ''}>
              افزودن
            </button>
          </div>

          <PromptList
            prompts={task.prompts}
            onAdd={onAddPrompt}
            onUpdate={onUpdatePrompt}
            onSetExecuted={onSetPromptExecuted}
            onDelete={onDeletePrompt}
          />
        </div>
      </div>
    </li>
  )
}
