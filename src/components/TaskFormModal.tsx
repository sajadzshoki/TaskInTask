import { useEffect, useRef, useState, type FormEvent } from 'react'
import { fromDateTimeInputValue, toDateTimeInputValue } from '../dateUtils'
import { STATUS_LABELS } from '../labels'
import { TASK_STATUSES, type Category, type Priority, type Task, type TaskDraft, type TaskStatus } from '../types'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { PersianDateTimeField } from './PersianDateTimeField'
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
  // A new task starts at the current date and time; the user can change it.
  const [scheduledInput, setScheduledInput] = useState(() =>
    toDateTimeInputValue(task ? task.scheduledAt : new Date().toISOString()),
  )
  const [submitting, setSubmitting] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  useBodyScrollLock()

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // The date picker handles Escape itself while its calendar is open.
      if (event.key === 'Escape' && !event.defaultPrevented) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const scheduledAt = fromDateTimeInputValue(scheduledInput)
  const canSubmit = title.trim() !== '' && scheduledAt !== null && !submitting

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canSubmit || scheduledAt === null) return
    // Keep the stored instant when the date was not touched, so seconds are not rounded away.
    const keepOriginal = task !== null && scheduledInput === toDateTimeInputValue(task.scheduledAt)
    setSubmitting(true)
    const ok = await onSubmit({
      title,
      description,
      priority,
      status,
      categoryId,
      scheduledAt: keepOriginal ? task.scheduledAt : scheduledAt,
    })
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
        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="modal-body">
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

            <div className="field">
              <span className="field-label">تاریخ و ساعت</span>
              <PersianDateTimeField label="تاریخ" value={scheduledInput} onChange={setScheduledInput} />
            </div>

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

            <div className="field">
              <span className="field-label" id="task-status-label">
                وضعیت
              </span>
              <div className="status-options" role="radiogroup" aria-labelledby="task-status-label">
                {TASK_STATUSES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={status === value}
                    className={`status-option status-${value}${status === value ? ' is-active' : ''}`}
                    onClick={() => setStatus(value)}
                  >
                    <span className="status-dot" aria-hidden="true" />
                    {STATUS_LABELS[value]}
                  </button>
                ))}
              </div>
            </div>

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
          </div>

          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>
              انصراف
            </button>
            <button type="submit" className="button button-primary" disabled={!canSubmit} aria-busy={submitting}>
              {submitting ? (task ? 'در حال ذخیره…' : 'در حال ایجاد…') : task ? 'ذخیره تغییرات' : 'ایجاد تسک'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
