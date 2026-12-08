import { PRIORITY_LABELS } from '../labels'
import type { Priority } from '../types'

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={`priority-badge priority-${priority}`}>
      <span className="priority-dot" aria-hidden="true" />
      {PRIORITY_LABELS[priority]}
    </span>
  )
}
