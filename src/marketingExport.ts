import {
  MARKETING_CHANNEL_LABELS,
  MARKETING_PURPOSE_LABELS,
  MARKETING_RECEPTION_LABELS,
} from './labels'
import { formatScheduledAt } from './dateUtils'
import { downloadFile } from './exportFiles'
import { buildWorkbook, type SheetData } from './xlsx'
import type { MarketingExportState } from '../shared/marketing'

export function buildMarketingJsonFile(data: MarketingExportState): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
}

function contactSheet(data: MarketingExportState): SheetData {
  const appName = new Map(data.apps.map((app) => [app.id, app.name]))
  const header = [
    'هدف',
    'نام',
    'شماره',
    'نام کسب‌وکار',
    'اینستاگرام',
    'اپ‌ها',
    'دسترسی اجتماعی',
    'استقبال',
    'توضیحات',
    'تاریخ ایجاد',
    'آخرین بروزرسانی',
  ]
  const rows = data.contacts.map((contact) => [
    MARKETING_PURPOSE_LABELS[contact.purpose],
    contact.name,
    contact.phone,
    contact.businessName,
    contact.instagram,
    contact.appIds.map((id) => appName.get(id) ?? id).join('، '),
    contact.channels.map((channel) => MARKETING_CHANNEL_LABELS[channel]).join('، '),
    contact.reception === '' ? '' : MARKETING_RECEPTION_LABELS[contact.reception],
    contact.notes,
    formatScheduledAt(contact.createdAt),
    formatScheduledAt(contact.updatedAt),
  ])
  return { name: 'مخاطبین', rows: [header, ...rows] }
}

function appSheet(data: MarketingExportState): SheetData {
  const header = ['نام اپ', 'تاریخ ایجاد', 'آخرین بروزرسانی']
  const rows = data.apps.map((app) => [
    app.name,
    formatScheduledAt(app.createdAt),
    formatScheduledAt(app.updatedAt),
  ])
  return { name: 'اپ‌ها', rows: [header, ...rows] }
}

export function buildMarketingExcelFile(data: MarketingExportState): Blob {
  return buildWorkbook([contactSheet(data), appSheet(data)])
}

export function marketingExportFileName(extension: 'json' | 'xlsx'): string {
  const date = new Date().toISOString().slice(0, 10)
  return `marketing-${date}.${extension}`
}

export { downloadFile }
