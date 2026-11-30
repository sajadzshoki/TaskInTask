import { PersianDatePicker } from './PersianDatePicker'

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

/** Two Persian date fields that keep tasks whose date falls in the range (both ends included). */
export function DateFilter({ value, onChange }: DateFilterProps) {
  const hasRange = value.from !== '' || value.to !== ''

  return (
    <div className="date-filter" role="group" aria-label="فیلتر تاریخ">
      <div className="date-filter-field">
        <span>از تاریخ</span>
        <PersianDatePicker
          label="از تاریخ"
          value={value.from}
          max={value.to}
          onChange={(from) => onChange({ ...value, from })}
        />
      </div>
      <div className="date-filter-field">
        <span>تا تاریخ</span>
        <PersianDatePicker
          label="تا تاریخ"
          value={value.to}
          min={value.from}
          onChange={(to) => onChange({ ...value, to })}
        />
      </div>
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
