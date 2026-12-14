import { STATUS_LABELS } from '../labels'
import { TASK_STATUSES, type TaskStatus } from '../types'

interface StatusSelectProps {
  value: TaskStatus
  taskTitle: string
  disabled?: boolean
  busy?: boolean
  onChange: (status: TaskStatus) => void
}

/** Shows and changes a task's status. The colour follows the status. */
export function StatusSelect({ value, taskTitle, disabled = false, busy = false, onChange }: StatusSelectProps) {
  return (
    <span className={`status-control status-${value}${busy ? ' is-busy' : ''}`} aria-busy={busy}>
      <select
        className="status-select"
        value={value}
        disabled={disabled || busy}
        onChange={(event) => onChange(event.target.value as TaskStatus)}
        aria-label={`وضعیت «${taskTitle}»`}
      >
        {TASK_STATUSES.map((status) => (
          <option key={status} value={status}>
            {STATUS_LABELS[status]}
          </option>
        ))}
      </select>
    </span>
  )
}
