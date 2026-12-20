import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { STATUS_LABELS } from '../labels'
import { TASK_STATUSES, type TaskStatus } from '../types'
import { CheckIcon, ChevronDownIcon } from './icons'

interface StatusSelectProps {
  value: TaskStatus
  taskTitle: string
  disabled?: boolean
  busy?: boolean
  onChange: (status: TaskStatus) => void
}

/** Shows and changes a task's status from a menu styled like the rest of the app. */
export function StatusSelect({ value, taskTitle, disabled = false, busy = false, onChange }: StatusSelectProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(() => TASK_STATUSES.indexOf(value))
  const [openUpward, setOpenUpward] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const listId = useId()
  const locked = disabled || busy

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

  useEffect(() => {
    if (locked) setOpen(false)
  }, [locked])

  const openMenu = () => {
    const rect = rootRef.current?.getBoundingClientRect()
    setOpenUpward(Boolean(rect && window.innerHeight - rect.bottom < 210 && rect.top > 210))
    setActiveIndex(Math.max(0, TASK_STATUSES.indexOf(value)))
    setOpen(true)
  }

  const closeMenu = (restoreFocus: boolean) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  const choose = (status: TaskStatus) => {
    closeMenu(true)
    if (status !== value) onChange(status)
  }

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeMenu(true)
      return
    }
    if (event.key === 'Tab') {
      setOpen(false)
      return
    }
    const last = TASK_STATUSES.length - 1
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
    <div
      ref={rootRef}
      className={`status-control status-${value}${busy ? ' is-busy' : ''}${open ? ' is-open' : ''}`}
      aria-busy={busy}
    >
      <button
        ref={triggerRef}
        type="button"
        className="status-select"
        disabled={locked}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`وضعیت «${taskTitle}»: ${STATUS_LABELS[value]}`}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault()
            openMenu()
          }
        }}
      >
        <span className="status-dot" aria-hidden="true" />
        <span>{STATUS_LABELS[value]}</span>
        <ChevronDownIcon size={13} />
      </button>
      {open && (
        <div
          id={listId}
          className={`status-menu${openUpward ? ' is-upward' : ''}`}
          role="listbox"
          aria-label={`وضعیت «${taskTitle}»`}
          onKeyDown={onMenuKeyDown}
        >
          {TASK_STATUSES.map((status, index) => (
            <button
              key={status}
              ref={(node) => {
                optionRefs.current[index] = node
              }}
              type="button"
              role="option"
              aria-selected={status === value}
              tabIndex={index === activeIndex ? 0 : -1}
              className={`status-menu-item status-${status}${status === value ? ' is-selected' : ''}`}
              onClick={() => choose(status)}
              onMouseEnter={() => setActiveIndex(index)}
            >
              <span className="status-dot" aria-hidden="true" />
              <span className="status-menu-label">{STATUS_LABELS[status]}</span>
              {status === value && <CheckIcon size={14} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
