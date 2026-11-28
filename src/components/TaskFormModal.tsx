import { useEffect, useRef, useState, type FormEvent } from 'react'
import { STATUS_LABELS } from '../labels'
import { TASK_STATUSES, type Category, type Priority, type Task, type TaskDraft, type TaskStatus } from '../types'
import { XIcon } from './icons'

interface TaskFormModalProps {
  /** The task being edited, or null when creating a new task. */
  task: Task | null
  categories: Category[]
  /** Category pre-selected for a new task (the active chip, if any). */
  defaultCategoryId: string | null
  onClose: () => void
  /** Resolves to true when the task was saved. */
  onSubmit: (draft: TaskDraft) => Promise<boolean>
}

const priorities: { value: Priority; label: string }[] = [
  { value: 'low', label: 'کم' },
  { value: 'medium', label: 'متوسط' },
  { value: 'high', label: 'زیاد' },
]

export function TaskFormModal({
  task,
  categories,
  defaultCategoryId,
  onClose,
  onSubmit,
}: TaskFormModalProps) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium')
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'not_started')
  const [categoryId, setCategoryId] = useState<string | null>(
    task ? task.categoryId : defaultCategoryId,
  )
  const [submitting, setSubmitting] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const canSubmit = title.trim() !== '' && !submitting

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return
    setSubmitting(true)
    const ok = await onSubmit({ title, description, priority, status, categoryId })
    if (!ok) setSubmitting(false)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-form-heading"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="task-form-heading">{task ? 'ویرایش تسک' : 'تسک جدید'}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="بستن">
            <XIcon />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <label className="field">
            <span className="field-label">عنوان</span>
            <input
              ref={titleRef}
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="چه کاری باید انجام شود؟"
              maxLength={200}
            />
          </label>

          <label className="field">
            <span className="field-label">
              توضیحات <span className="field-optional">(اختیاری)</span>
            </span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              placeholder="جزئیات بیشتر..."
              maxLength={2000}
            />
          </label>

          <label className="field">
            <span className="field-label">دسته</span>
            <select
              className="field-select"
              value={categoryId ?? ''}
              onChange={(event) => setCategoryId(event.target.value === '' ? null : event.target.value)}
            >
              <option value="">بدون دسته</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field-label">وضعیت</span>
            <select
              className="field-select"
              value={status}
              onChange={(event) => setStatus(event.target.value as TaskStatus)}
            >
              {TASK_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </label>

          <div className="field">
            <span className="field-label">اولویت</span>
            <div className="priority-options" role="radiogroup" aria-label="اولویت">
              {priorities.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={priority === value}
                  className={`priority-option priority-option-${value}${
                    priority === value ? ' priority-option-active' : ''
                  }`}
                  onClick={() => setPriority(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose}>
              انصراف
            </button>
            <button type="submit" className="button button-primary" disabled={!canSubmit}>
              {task ? 'ذخیره تغییرات' : 'ایجاد تسک'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
