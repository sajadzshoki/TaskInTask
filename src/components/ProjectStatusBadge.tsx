import type { ProjectStatus } from '../../shared/projects'
import { PROJECT_STATUS_LABELS } from '../projectLabels'

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <span className={`project-status project-status-${status}`}>
      <span className="status-dot" aria-hidden="true" />
      {PROJECT_STATUS_LABELS[status]}
    </span>
  )
}
