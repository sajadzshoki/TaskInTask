import { ChevronDownIcon, ChevronUpIcon } from './icons'

interface ExpandControlsProps {
  /** Number of visible tasks. */
  count: number
  /** How many of the visible tasks are open. */
  openCount: number
  onExpandAll: () => void
  onCollapseAll: () => void
}

/** Two separate buttons: open every visible task, or close every visible task. */
export function ExpandControls({ count, openCount, onExpandAll, onCollapseAll }: ExpandControlsProps) {
  const allOpen = count > 0 && openCount === count
  const noneOpen = openCount === 0

  return (
    <div className="expand-controls">
      <button
        type="button"
        className="button button-secondary button-small expand-control"
        onClick={onExpandAll}
        disabled={count === 0 || allOpen}
      >
        <ChevronDownIcon size={14} />
        <span>باز کردن همه</span>
      </button>
      <button
        type="button"
        className="button button-secondary button-small expand-control"
        onClick={onCollapseAll}
        disabled={count === 0 || noneOpen}
      >
        <ChevronUpIcon size={14} />
        <span>بستن همه</span>
      </button>
    </div>
  )
}
