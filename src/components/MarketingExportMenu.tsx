import { useEffect, useRef, useState } from 'react'
import { ChevronDownIcon, DownloadIcon } from './icons'
import type { ExportFormat } from './ExportMenu'

interface MarketingExportMenuProps {
  busy: boolean
  onExport: (format: ExportFormat) => void
}

export function MarketingExportMenu({ busy, onExport }: MarketingExportMenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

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
        title="خروجی همه مخاطبین"
      >
        <DownloadIcon size={14} />
        <span>{busy ? 'در حال آماده‌سازی…' : 'خروجی'}</span>
        <ChevronDownIcon size={14} />
      </button>
      {open && (
        <div className="export-menu-popover">
          <p className="export-menu-scope">همه‌ی مخاطبین مارکتینگ</p>
          <button type="button" className="export-menu-item" onClick={() => choose('json')}>
            <span className="export-menu-name">JSON</span>
            <span className="export-menu-hint">پشتیبان کامل داده‌ها</span>
          </button>
          <button type="button" className="export-menu-item" onClick={() => choose('xlsx')}>
            <span className="export-menu-name">Excel (.xlsx)</span>
            <span className="export-menu-hint">مخاطبین و اپ‌ها</span>
          </button>
        </div>
      )}
    </div>
  )
}
