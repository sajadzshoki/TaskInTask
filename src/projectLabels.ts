import { PROJECT_STATUSES, type ProjectStatus } from '../shared/projects'

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  not_started: 'شروع نشده',
  in_progress: 'در حال اجرا',
  completed: 'تمام شده',
  delivered: 'تحویل داده شده',
}

export const PROJECT_STATUS_OPTIONS = PROJECT_STATUSES.map((value) => ({
  value,
  label: PROJECT_STATUS_LABELS[value],
}))
