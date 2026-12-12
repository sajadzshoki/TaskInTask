import type { Priority, TaskStatus } from './types'
import type { MarketingChannel, MarketingPurpose, MarketingReception } from '../shared/marketing'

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

export const MARKETING_PURPOSE_LABELS: Record<MarketingPurpose, string> = {
  app_promo: 'تبلیغ اپ',
  lead_hunt: 'پیدا کردن کسب‌وکار',
}

export const MARKETING_RECEPTION_LABELS: Record<MarketingReception, string> = {
  low: 'کم',
  medium: 'متوسط',
  high: 'زیاد',
}

export const MARKETING_CHANNEL_LABELS: Record<MarketingChannel, string> = {
  instagram: 'اینستاگرام',
  telegram: 'تلگرام',
  whatsapp: 'واتساپ',
  bale: 'بله',
  eita: 'ایتا',
  sms: 'اس‌ام‌اس',
}
