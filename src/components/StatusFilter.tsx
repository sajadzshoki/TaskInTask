import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { STATUS_LABELS } from '../labels'
import { toPersianDigits } from '../taskUtils'
import { TASK_STATUSES, type TaskStatus } from '../types'
import { CheckIcon, ChevronDownIcon } from './icons'

interface StatusFilterProps {
  /** Number of tasks with each status, across all tasks. */
  counts: Record<TaskStatus, number>
  /** Number of tasks across all statuses. */
  total: number
  /** Selected status, or null for "All". */
  activeStatus: TaskStatus | null
  onSelect: (status: TaskStatus | null) => void
}

interface FilterOption {
  value: TaskStatus | null
  label: string
  count: number
}

/** Menu that filters tasks by status. Each option shows how many tasks have that status. */
export function StatusFilter({ counts, total, activeStatus, onSelect }: StatusFilterProps) {
  const options: FilterOption[] = [
    { value: null, label: 'همه‌ی وضعیت‌ها', count: total },
    ...TASK_STATUSES.map((status) => ({
      value: status,
      label: STATUS_LABELS[status],
      count: counts[status],
    })),
  ]
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === activeStatus),
  )
  const selected = options[selectedIndex]

  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(selectedIndex)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const listId = useId()

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus()
  }, [open, activeIndex])

  const openMenu = () => {
    setActiveIndex(selectedIndex)
    setOpen(true)
  }

  const closeMenu = (restoreFocus: boolean) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  const choose = (status: TaskStatus | null) => {
    closeMenu(true)
    if (status !== activeStatus) onSelect(status)
  }

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu(true)
      return
    }
    if (event.key === 'Tab') {
      setOpen(false)
      return
    }
    const last = options.length - 1
    let next = activeIndex
    if (event.key === 'ArrowDown') next = activeIndex >= last ? 0 : activeIndex + 1
    else if (event.key === 'ArrowUp') next = activeIndex <= 0 ? last : activeIndex - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    else return
    event.preventDefault()
    setActiveIndex(next)
  }

  return (
    <div ref={rootRef} className={`status-filter${open ? ' is-open' : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`status-filter-trigger${activeStatus ? ` status-${activeStatus}` : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`فیلتر وضعیت: ${selected.label}`}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault()
            openMenu()
          }
        }}
      >
        {activeStatus && <span className="status-dot" aria-hidden="true" />}
        <span>
          {selected.label} ({toPersianDigits(selected.count)})
        </span>
        <ChevronDownIcon size={14} />
      </button>
      {open && (
        <div
          id={listId}
          className="status-menu status-filter-menu"
          role="listbox"
          aria-label="فیلتر وضعیت"
          onKeyDown={onMenuKeyDown}
        >
          {options.map((option, index) => (
            <button
              key={option.value ?? 'all'}
              ref={(node) => {
                optionRefs.current[index] = node
              }}
              type="button"
              role="option"
              aria-selected={option.value === activeStatus}
              tabIndex={index === activeIndex ? 0 : -1}
              className={`status-menu-item${option.value ? ` status-${option.value}` : ' status-all'}${
                option.value === activeStatus ? ' is-selected' : ''
              }`}
              onClick={() => choose(option.value)}
              onMouseEnter={() => setActiveIndex(index)}
            >
              <span className="status-dot" aria-hidden="true" />
              <span className="status-menu-label">{option.label}</span>
              <span className="status-menu-count">{toPersianDigits(option.count)}</span>
              {option.value === activeStatus && <CheckIcon size={14} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
