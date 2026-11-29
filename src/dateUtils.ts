// Dates are stored as ISO instants. They are shown in the Persian (Jalali) calendar,
// using the browser's own Intl support, and edited in the local time zone.

const PERSIAN_LOCALE = 'fa-IR-u-ca-persian'

const persianDateFormat = new Intl.DateTimeFormat(PERSIAN_LOCALE, {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const persianTimeFormat = new Intl.DateTimeFormat(PERSIAN_LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const pad = (value: number) => String(value).padStart(2, '0')

/** Shows an ISO instant as a Persian date and time, e.g. "۱۴۰۵/۰۸/۲۷ ۱۰:۳۰". */
export function formatScheduledAt(iso: string): string {
  const date = new Date(iso)
  return `${persianDateFormat.format(date)} ${persianTimeFormat.format(date)}`
}

/** The local calendar day of an ISO instant, as "YYYY-MM-DD". */
export function toLocalDateKey(iso: string): string {
  const date = new Date(iso)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The local date and time of an ISO instant, in the format a datetime-local input expects. */
export function toDateTimeInputValue(iso: string): string {
  const date = new Date(iso)
  return `${toLocalDateKey(iso)}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Reads a datetime-local value (local time) and returns it as an ISO instant, or null if invalid. */
export function fromDateTimeInputValue(value: string): string | null {
  if (value === '') return null
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? null : new Date(time).toISOString()
}
