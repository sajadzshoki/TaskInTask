import { STATUS_LABELS } from '../labels'
import { toPersianDigits } from '../taskUtils'
import { TASK_STATUSES, type TaskStatus } from '../types'

interface StatusFilterProps {
  /** Number of tasks with each status, across all tasks. */
  counts: Record<TaskStatus, number>
  /** Number of tasks across all statuses. */
  total: number
  /** Selected status, or null for "All". */
  activeStatus: TaskStatus | null
  onSelect: (status: TaskStatus | null) => void
}

/** Dropdown that filters tasks by status. Each option shows how many tasks have that status. */
export function StatusFilter({ counts, total, activeStatus, onSelect }: StatusFilterProps) {
  return (
    <select
      className="field-select filter-select"
      aria-label="فیلتر وضعیت"
      value={activeStatus ?? ''}
      onChange={(event) =>
        onSelect(event.target.value === '' ? null : (event.target.value as TaskStatus))
      }
    >
      <option value="">همه‌ی وضعیت‌ها ({toPersianDigits(total)})</option>
      {TASK_STATUSES.map((status) => (
        <option key={status} value={status}>
          {STATUS_LABELS[status]} ({toPersianDigits(counts[status])})
        </option>
      ))}
    </select>
  )
}
