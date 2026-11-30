import { PersianDatePicker } from './PersianDatePicker'
import { toPersianDigits } from '../taskUtils'

interface PersianDateTimeFieldProps {
  /** Local date and time as "YYYY-MM-DDTHH:mm", or "" when no date is chosen. */
  value: string
  onChange: (value: string) => void
  /** Accessible name of the date part. */
  label: string
}

const pad2 = (value: number) => String(value).padStart(2, '0')
const HOURS = Array.from({ length: 24 }, (_, index) => pad2(index))
const MINUTES = Array.from({ length: 60 }, (_, index) => pad2(index))

/**
 * A Persian date picker and a 24-hour time (two selects with Persian digits),
 * combined into one local date-time value. Changing the date keeps the time;
 * the time is disabled until a date is chosen.
 */
export function PersianDateTimeField({ value, onChange, label }: PersianDateTimeFieldProps) {
  const [day = '', time = ''] = value.split('T')
  const hour = time.slice(0, 2) || '00'
  const minute = time.slice(3, 5) || '00'

  const changeDay = (nextDay: string) => {
    if (nextDay === '') onChange('')
    else onChange(`${nextDay}T${time || '00:00'}`)
  }

  const changeTime = (nextHour: string, nextMinute: string) => {
    if (day === '') return
    onChange(`${day}T${nextHour}:${nextMinute}`)
  }

  return (
    <div className="date-time-field">
      <PersianDatePicker label={label} value={day} onChange={changeDay} />
      <div className="time-select-group" role="group" aria-label={`ساعت ${label}`}>
        <select
          className="field-select time-select"
          value={hour}
          disabled={day === ''}
          onChange={(event) => changeTime(event.target.value, minute)}
          aria-label="ساعت"
        >
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {toPersianDigits(h)}
            </option>
          ))}
        </select>
        <span className="time-select-separator" aria-hidden="true">
          :
        </span>
        <select
          className="field-select time-select"
          value={minute}
          disabled={day === ''}
          onChange={(event) => changeTime(hour, event.target.value)}
          aria-label="دقیقه"
        >
          {MINUTES.map((m) => (
            <option key={m} value={m}>
              {toPersianDigits(m)}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
