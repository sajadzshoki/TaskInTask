import type { ChangeEvent } from 'react'

export interface DateRange {
  /** "YYYY-MM-DD" in local time, or "" for no lower bound. */
  from: string
  /** "YYYY-MM-DD" in local time, or "" for no upper bound. */
  to: string
}

interface DateFilterProps {
  value: DateRange
  onChange: (range: DateRange) => void
}

/** Two date inputs that keep tasks whose date falls in the range (both ends included). */
export function DateFilter({ value, onChange }: DateFilterProps) {
  const hasRange = value.from !== '' || value.to !== ''

  const handle = (key: keyof DateRange) => (event: ChangeEvent<HTMLInputElement>) =>
    onChange({ ...value, [key]: event.target.value })

  return (
    <div className="date-filter" role="group" aria-label="فیلتر تاریخ">
      <label className="date-filter-field">
        <span>از تاریخ</span>
        <input type="date" value={value.from} max={value.to || undefined} onChange={handle('from')} />
      </label>
      <label className="date-filter-field">
        <span>تا تاریخ</span>
        <input type="date" value={value.to} min={value.from || undefined} onChange={handle('to')} />
      </label>
      {hasRange && (
        <button
          type="button"
          className="button button-secondary button-small"
          onClick={() => onChange({ from: '', to: '' })}
        >
          پاک کردن تاریخ
        </button>
      )}
    </div>
  )
}
