import type { Priority, TaskStatus } from './types'

export const STATUS_LABELS: Record<TaskStatus, string> = {
  not_started: 'شروع نشده',
  prompt_provided: 'پرامپت ارائه شده',
  prompt_not_provided: 'پرامپت ارائه نشده',
  completed: 'تکمیل شده',
  tested: 'تست شده',
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'زیاد',
  medium: 'متوسط',
  low: 'کم',
}
