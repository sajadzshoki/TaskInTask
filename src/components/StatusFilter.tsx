import type { CSSProperties } from 'react'
import { STATUS_LABELS } from '../labels'
import { toPersianDigits } from '../taskUtils'
import { TASK_STATUSES, type Task, type TaskStatus } from '../types'

interface StatusFilterProps {
  tasks: Task[]
  /** Selected status, or null for "All". */
  activeStatus: TaskStatus | null
  onSelect: (status: TaskStatus | null) => void
}

/** Chips that filter tasks by status. The dot colour matches the status control. */
export function StatusFilter({ tasks, activeStatus, onSelect }: StatusFilterProps) {
  const countFor = (status: TaskStatus) => tasks.filter((task) => task.status === status).length

  return (
    <div className="category-bar status-bar" role="group" aria-label="فیلتر وضعیت">
      <button
        type="button"
        className="chip"
        aria-pressed={activeStatus === null}
        onClick={() => onSelect(null)}
      >
        <span>همه‌ی وضعیت‌ها</span>
      </button>

      {TASK_STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          className={`chip status-chip status-${status}`}
          style={{ '--chip-color': `var(--status-${status.replace(/_/g, '-')})` } as CSSProperties}
          aria-pressed={activeStatus === status}
          onClick={() => onSelect(status)}
        >
          <span className="chip-dot" aria-hidden="true" />
          <span>{STATUS_LABELS[status]}</span>
          <span className="chip-count">{toPersianDigits(countFor(status))}</span>
        </button>
      ))}
    </div>
  )
}
