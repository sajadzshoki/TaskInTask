import { ChevronDownIcon, ChevronUpIcon } from './icons'

interface ExpandControlsProps {
  /** Number of visible tasks. */
  count: number
  /** How many of the visible tasks are open. */
  openCount: number
  onExpandAll: () => void
  onCollapseAll: () => void
}

/** Segmented control: open every visible task, or close every visible task. */
export function ExpandControls({ count, openCount, onExpandAll, onCollapseAll }: ExpandControlsProps) {
  const allOpen = count > 0 && openCount === count
  const noneOpen = openCount === 0

  return (
    <div className="expand-controls" role="group" aria-label="باز و بسته کردن تسک‌ها">
      <button
        type="button"
        className="expand-control"
        onClick={onExpandAll}
        disabled={count === 0 || allOpen}
      >
        <ChevronDownIcon size={14} />
        <span>باز کردن همه</span>
      </button>
      <button
        type="button"
        className="expand-control"
        onClick={onCollapseAll}
        disabled={count === 0 || noneOpen}
      >
        <ChevronUpIcon size={14} />
        <span>بستن همه</span>
      </button>
    </div>
  )
}
