import type { TaskStatus } from './types'

export const STATUS_LABELS: Record<TaskStatus, string> = {
  not_started: 'شروع نشده',
  prompt_provided: 'پرامپت ارائه شده',
  prompt_not_provided: 'پرامپت ارائه نشده',
  completed: 'تکمیل شده',
  tested: 'تست شده',
}
