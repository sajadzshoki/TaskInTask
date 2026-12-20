import { useEffect, useRef, useState } from 'react'
import { ChevronDownIcon, DownloadIcon } from './icons'

export type ExportFormat = 'json' | 'xlsx'

interface ExportMenuProps {
  /** Name of the selected category, or null for everything. */
  scopeName: string | null
  busy: boolean
  onExport: (format: ExportFormat) => void
}

/** Exports the selected category (or all data) as JSON or Excel. */
export function ExportMenu({ scopeName, busy, onExport }: ExportMenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  // Close on an outside click or Escape.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const scopeLabel = scopeName === null ? 'همه‌ی تسک‌ها' : `دسته‌ی «${scopeName}»`

  const choose = (format: ExportFormat) => {
    setOpen(false)
    onExport(format)
  }

  return (
    <div className="export-menu" ref={rootRef}>
      <button
        type="button"
        className="export-menu-trigger"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        disabled={busy}
        title={`خروجی ${scopeLabel}`}
      >
        <DownloadIcon size={14} />
        <span>{busy ? 'در حال آماده‌سازی…' : `خروجی ${scopeName === null ? 'همه' : `«${scopeName}»`}`}</span>
        <ChevronDownIcon size={14} />
      </button>
      {open && (
        <div className="export-menu-popover">
          <p className="export-menu-scope">{scopeLabel}</p>
          <button type="button" className="export-menu-item" onClick={() => choose('json')}>
            <span className="export-menu-name">JSON</span>
            <span className="export-menu-hint">برای ورود دوباره به برنامه</span>
          </button>
          <button type="button" className="export-menu-item" onClick={() => choose('xlsx')}>
            <span className="export-menu-name">Excel (.xlsx)</span>
            <span className="export-menu-hint">تسک‌ها، پرامپت‌ها و زیرتسک‌ها</span>
          </button>
        </div>
      )}
    </div>
  )
}
