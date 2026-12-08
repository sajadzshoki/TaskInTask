import { toPersianDigits } from '../taskUtils'
import { ChevronLeftIcon, ChevronRightIcon } from './icons'

interface PaginationProps {
  page: number
  pageCount: number
  /** Number of tasks across all pages. */
  total: number
  onChange: (page: number) => void
}

/** Previous and next page buttons. Hidden when everything fits on one page. */
export function Pagination({ page, pageCount, total, onChange }: PaginationProps) {
  if (pageCount <= 1) return null

  return (
    <nav className="pagination" aria-label="صفحه‌بندی تسک‌ها">
      <button
        type="button"
        className="button button-secondary button-small"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
      >
        <ChevronRightIcon size={14} />
        <span>صفحه‌ی قبل</span>
      </button>
      <span className="pagination-status" aria-live="polite">
        صفحه {toPersianDigits(page)} از {toPersianDigits(pageCount)}
        <span className="pagination-total"> · {toPersianDigits(total)} تسک</span>
      </span>
      <button
        type="button"
        className="button button-secondary button-small"
        onClick={() => onChange(page + 1)}
        disabled={page >= pageCount}
      >
        <span>صفحه‌ی بعد</span>
        <ChevronLeftIcon size={14} />
      </button>
    </nav>
  )
}
