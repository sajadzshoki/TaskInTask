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

// ----- Calendar-day keys ("YYYY-MM-DD") used by the date filter -----

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

/** Parses a "YYYY-MM-DD" key into calendar parts, or null if malformed. */
export function parseDayKey(key: string): { year: number; month: number; day: number } | null {
  const match = DAY_KEY.exec(key)
  if (!match) return null
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
}

export function toDayKey(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`
}

/** Today's local calendar day as "YYYY-MM-DD". */
export function todayDayKey(): string {
  const now = new Date()
  return toDayKey(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

/**
 * Turns a "YYYY-MM-DD" range (both ends inclusive, either may be empty) into
 * ISO instants for the server: `from` is the start of the first day, `before`
 * the start of the day after the last one. Both are local midnights.
 */
export function dayRangeToInstants(from: string, to: string): { from: string; before: string } {
  const start = parseDayKey(from)
  const end = parseDayKey(to)
  return {
    from: start ? new Date(start.year, start.month - 1, start.day).toISOString() : '',
    before: end ? new Date(end.year, end.month - 1, end.day + 1).toISOString() : '',
  }
}
