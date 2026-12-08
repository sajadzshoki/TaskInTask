import { formatScheduledAt } from './dateUtils'
import { PRIORITY_LABELS, STATUS_LABELS } from './labels'
import { toPersianDigits } from './taskUtils'
import type { AppState, Task } from './types'
import { buildWorkbook, type SheetData } from './xlsx'

/** The same JSON shape the import accepts. */
export function buildJsonFile(data: AppState): Blob {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
}

const yesNo = (value: boolean) => (value ? 'بله' : 'خیر')

function taskSheet(tasks: Task[], categoryName: (id: string | null) => string): SheetData {
  const header = [
    'عنوان',
    'توضیحات',
    'دسته',
    'اولویت',
    'وضعیت',
    'زمان تسک',
    'مورد علاقه',
    'زیرتسک‌ها',
    'تعداد پرامپت‌ها',
    'تاریخ ایجاد',
    'آخرین بروزرسانی',
  ]
  const rows = tasks.map((task) => {
    const done = task.subtasks.filter((subtask) => subtask.completed).length
    return [
      task.title,
      task.description,
      categoryName(task.categoryId),
      PRIORITY_LABELS[task.priority],
      STATUS_LABELS[task.status],
      formatScheduledAt(task.scheduledAt),
      yesNo(task.favorite),
      task.subtasks.length === 0 ? '' : `${toPersianDigits(done)} از ${toPersianDigits(task.subtasks.length)}`,
      toPersianDigits(task.prompts.length),
      formatScheduledAt(task.createdAt),
      formatScheduledAt(task.updatedAt),
    ]
  })
  return { name: 'تسک‌ها', rows: [header, ...rows] }
}

function promptSheet(tasks: Task[]): SheetData {
  const header = ['تسک', 'شماره پرامپت', 'عنوان پرامپت', 'متن پرامپت', 'اجرا شد']
  const rows = tasks.flatMap((task) =>
    // Prompts are stored newest first; numbering counts from the oldest, as in the app.
    task.prompts.map((prompt, index) => [
      task.title,
      toPersianDigits(task.prompts.length - index),
      prompt.title,
      prompt.content,
      yesNo(prompt.executed),
    ]),
  )
  return { name: 'پرامپت‌ها', rows: [header, ...rows] }
}

function subtaskSheet(tasks: Task[]): SheetData {
  const header = ['تسک', 'زیرتسک', 'انجام شد']
  const rows = tasks.flatMap((task) =>
    task.subtasks.map((subtask) => [task.title, subtask.title, yesNo(subtask.completed)]),
  )
  return { name: 'زیرتسک‌ها', rows: [header, ...rows] }
}

/** One workbook: tasks, prompts and subtasks, each on its own sheet. */
export function buildExcelFile(data: AppState): Blob {
  const names = new Map(data.categories.map((category) => [category.id, category.name]))
  const categoryName = (id: string | null) => (id === null ? '' : (names.get(id) ?? ''))
  return buildWorkbook([
    taskSheet(data.tasks, categoryName),
    promptSheet(data.tasks),
    subtaskSheet(data.tasks),
  ])
}

/** Starts a browser download of the blob. */
export function downloadFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** A file name that is safe on common systems. */
export function exportFileName(scope: string, extension: 'json' | 'xlsx'): string {
  const safeScope = scope.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '') || 'all'
  const date = new Date().toISOString().slice(0, 10)
  return `tasks-${safeScope}-${date}.${extension}`
}
