import { STATUS_LABELS } from '../labels'
import { toPersianDigits } from '../taskUtils'
import { TASK_STATUSES, type Task, type TaskStatus } from '../types'

interface StatusFilterProps {
  tasks: Task[]
  /** Selected status, or null for "All". */
  activeStatus: TaskStatus | null
  onSelect: (status: TaskStatus | null) => void
}

/** Dropdown that filters tasks by status. Each option shows how many tasks have that status. */
export function StatusFilter({ tasks, activeStatus, onSelect }: StatusFilterProps) {
  const countFor = (status: TaskStatus) => tasks.filter((task) => task.status === status).length

  return (
    <select
      className="field-select filter-select"
      aria-label="فیلتر وضعیت"
      value={activeStatus ?? ''}
      onChange={(event) =>
        onSelect(event.target.value === '' ? null : (event.target.value as TaskStatus))
      }
    >
      <option value="">همه‌ی وضعیت‌ها ({toPersianDigits(tasks.length)})</option>
      {TASK_STATUSES.map((status) => (
        <option key={status} value={status}>
          {STATUS_LABELS[status]} ({toPersianDigits(countFor(status))})
        </option>
      ))}
    </select>
  )
}
