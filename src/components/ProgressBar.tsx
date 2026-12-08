import { toPersianDigits } from '../taskUtils'

interface ProgressBarProps {
  percent: number
  completed: number
  total: number
}

function progressTone(percent: number, total: number): string {
  if (total === 0) return 'is-empty'
  if (percent >= 100) return 'is-done'
  if (percent >= 50) return 'is-mid'
  if (percent > 0) return 'is-low'
  return 'is-empty'
}

export function ProgressBar({ percent, completed, total }: ProgressBarProps) {
  const tone = progressTone(percent, total)

  return (
    <div className={`progress ${tone}`}>
      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`پیشرفت: ${toPersianDigits(completed)} از ${toPersianDigits(total)} انجام شده`}
      >
        <div className="progress-fill" style={{ width: `${percent}%` }} />
      </div>
      <span className="progress-text">
        <span className="progress-count">
          {toPersianDigits(completed)}/{toPersianDigits(total)}
        </span>
        <span className="progress-sep" aria-hidden="true">
          ·
        </span>
        <span className="progress-percent">{toPersianDigits(percent)}٪</span>
      </span>
    </div>
  )
}
