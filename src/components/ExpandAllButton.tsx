import { ChevronDownIcon } from './icons'

interface ExpandAllButtonProps {
  /** True when every visible task is open. The button then closes them. */
  allExpanded: boolean
  disabled: boolean
  onToggle: () => void
}

/** Opens or closes every visible task card at once. */
export function ExpandAllButton({ allExpanded, disabled, onToggle }: ExpandAllButtonProps) {
  return (
    <button
      type="button"
      className="button button-secondary button-small expand-all"
      onClick={onToggle}
      disabled={disabled}
    >
      <span className={`expand-all-icon${allExpanded ? ' expand-all-icon-open' : ''}`} aria-hidden="true">
        <ChevronDownIcon size={14} />
      </span>
      <span>{allExpanded ? 'بستن همه' : 'باز کردن همه'}</span>
    </button>
  )
}
