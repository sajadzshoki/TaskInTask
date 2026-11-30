import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  gregorianToJalali,
  jalaliDaysInMonth,
  jalaliToGregorian,
  jalaliWeekdayIndex,
} from '../jalali'
import { parseDayKey, toDayKey, todayDayKey } from '../dateUtils'
import { toPersianDigits } from '../taskUtils'
import { ChevronLeftIcon, ChevronRightIcon, ChevronDownIcon } from './icons'

interface PersianDatePickerProps {
  /** "YYYY-MM-DD" (local calendar day), or "" when no date is chosen. */
  value: string
  onChange: (value: string) => void
  /** Accessible name for the field. */
  label: string
  /** Earliest and latest selectable days, "YYYY-MM-DD". Empty means no limit. */
  min?: string
  max?: string
}

interface MonthView {
  year: number
  /** 1 to 12 */
  month: number
}

const WEEKDAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] // Saturday first, as in Iran

const monthNameFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long' })

function monthName(view: MonthView): string {
  const start = jalaliToGregorian({ year: view.year, month: view.month, day: 1 })
  // Noon UTC keeps the name right in every time zone.
  return monthNameFormat.format(new Date(Date.UTC(start.year, start.month - 1, start.day, 12)))
}

/** The month to show: the month of the chosen day, or of today when nothing is chosen. */
function viewFor(key: string): MonthView {
  const parts = parseDayKey(key) ?? parseDayKey(todayDayKey())
  if (!parts) throw new Error('today is always a valid day key')
  const jalali = gregorianToJalali(parts)
  return { year: jalali.year, month: jalali.month }
}

const toPersianNumber = (value: number) => toPersianDigits(String(value).padStart(2, '0'))

/** "۱۴۰۵/۰۸/۲۷" for a stored day key. */
export function formatPersianDay(key: string): string {
  const parts = parseDayKey(key)
  if (!parts) return ''
  const jalali = gregorianToJalali(parts)
  return `${toPersianDigits(jalali.year)}/${toPersianNumber(jalali.month)}/${toPersianNumber(jalali.day)}`
}

/** A Persian (Jalali) date field: a button that opens a month calendar. Values are "YYYY-MM-DD". */
export function PersianDatePicker({ value, onChange, label, min, max }: PersianDatePickerProps) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<MonthView>(() => viewFor(value))
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverId = useId()

  // Close on an outside click, or on Escape (returning focus to the field).
  // Close on an outside click.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  // Escape closes the calendar only. It stops here, so a surrounding dialog stays open.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open || event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    setOpen(false)
    triggerRef.current?.focus()
  }

  const toggle = () => {
    if (!open) setView(viewFor(value))
    setOpen((current) => !current)
  }

  const shiftMonth = (delta: number) =>
    setView((current) => {
      const index = current.year * 12 + (current.month - 1) + delta
      return { year: Math.floor(index / 12), month: (index % 12) + 1 }
    })

  const choose = (key: string) => {
    onChange(key)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const todayKey = todayDayKey()
  const title = `${monthName(view)} ${toPersianDigits(view.year)}`
  const cells: (number | null)[] = [
    ...Array.from({ length: jalaliWeekdayIndex({ year: view.year, month: view.month, day: 1 }) }, () => null),
    ...Array.from({ length: jalaliDaysInMonth(view.year, view.month) }, (_, index) => index + 1),
  ]

  const keyForDay = (day: number): string => {
    const g = jalaliToGregorian({ year: view.year, month: view.month, day })
    return toDayKey(g.year, g.month, g.day)
  }

  return (
    <div className="date-picker" ref={rootRef} onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        className="date-picker-trigger"
        onClick={toggle}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
      >
        <span className={value ? undefined : 'date-picker-placeholder'}>
          {value ? formatPersianDay(value) : 'انتخاب تاریخ'}
        </span>
        <ChevronDownIcon size={14} />
      </button>

      {open && (
        <div id={popoverId} className="date-picker-popover" role="dialog" aria-label={label}>
          <div className="date-picker-header">
            {/* In RTL the first item sits on the right, so "previous" comes first. */}
            <button type="button" className="date-picker-nav" onClick={() => shiftMonth(-1)} aria-label="ماه قبل">
              <ChevronRightIcon size={16} />
            </button>
            <span className="date-picker-title">{title}</span>
            <button type="button" className="date-picker-nav" onClick={() => shiftMonth(1)} aria-label="ماه بعد">
              <ChevronLeftIcon size={16} />
            </button>
          </div>

          <div className="date-picker-grid">
            {WEEKDAYS.map((name) => (
              <span key={name} className="date-picker-weekday" aria-hidden="true">
                {name}
              </span>
            ))}
            {cells.map((day, index) => {
              if (day === null) return <span key={`blank-${index}`} aria-hidden="true" />
              const key = keyForDay(day)
              const disabled = (min !== undefined && min !== '' && key < min) || (max !== undefined && max !== '' && key > max)
              const selected = key === value
              return (
                <button
                  key={key}
                  type="button"
                  className={`date-picker-day${selected ? ' is-selected' : ''}${key === todayKey ? ' is-today' : ''}`}
                  onClick={() => choose(key)}
                  disabled={disabled}
                  aria-label={`${toPersianDigits(day)} ${title}`}
                  aria-pressed={selected}
                >
                  {toPersianDigits(day)}
                </button>
              )
            })}
          </div>

          <div className="date-picker-footer">
            <button type="button" className="button button-secondary button-small" onClick={() => choose(todayKey)}>
              امروز
            </button>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={() => choose('')}
              disabled={value === ''}
            >
              پاک کردن
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
