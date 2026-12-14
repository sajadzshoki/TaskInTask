import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { MarketingApp } from '../../shared/marketing'
import { MAX_MARKETING_APP_NAME_LENGTH } from '../../shared/marketing'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { toPersianDigits } from '../taskUtils'
import { TrashIcon, XIcon } from './icons'

interface MarketingAppManagerModalProps {
  apps: MarketingApp[]
  counts: Record<string, number>
  onClose: () => void
  onCreate: (name: string) => Promise<boolean>
  onUpdate: (id: string, name: string) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
}

export function MarketingAppManagerModal({
  apps,
  counts,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: MarketingAppManagerModalProps) {
  const [newName, setNewName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  useBodyScrollLock()

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const canCreate = newName.trim() !== '' && !submitting

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault()
    const name = newName.trim()
    if (!name || submitting) return
    setSubmitting(true)
    const ok = await onCreate(name)
    setSubmitting(false)
    if (ok) setNewName('')
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="marketing-app-manager-heading"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="marketing-app-manager-heading">مدیریت اپ‌ها</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="بستن">
            <XIcon />
          </button>
        </div>

        <div className="modal-body">
          <form className="category-create" onSubmit={(event) => void handleCreate(event)}>
            <input
              type="text"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="نام اپ جدید"
              maxLength={MAX_MARKETING_APP_NAME_LENGTH}
              aria-label="نام اپ جدید"
              disabled={submitting}
            />
            <button type="submit" className="button button-primary" disabled={!canCreate} aria-busy={submitting}>
              {submitting ? 'در حال افزودن…' : 'افزودن اپ'}
            </button>
          </form>

          <p className="category-note">
            حذف یک اپ، مخاطبین را پاک نمی‌کند؛ فقط لینک آن اپ از مخاطبین برداشته می‌شود.
          </p>

          {apps.length === 0 ? (
            <p className="category-empty">هنوز اپی تعریف نکرده‌ای.</p>
          ) : (
            <ul className="category-list">
              {apps.map((app) => (
                <AppRow
                  key={app.id}
                  app={app}
                  count={counts[app.id] ?? 0}
                  onRename={(name) => onUpdate(app.id, name)}
                  onDelete={() => onDelete(app.id)}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

function AppRow({
  app,
  count,
  onRename,
  onDelete,
}: {
  app: MarketingApp
  count: number
  onRename: (name: string) => Promise<boolean>
  onDelete: () => Promise<boolean>
}) {
  const [draft, setDraft] = useState(app.name)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState<null | 'rename' | 'delete'>(null)
  const busyLock = useRef(false)

  useEffect(() => {
    setDraft(app.name)
  }, [app.name])

  const run = async (key: 'rename' | 'delete', action: () => Promise<boolean>) => {
    if (busyLock.current) return
    busyLock.current = true
    setBusy(key)
    try {
      await action()
    } finally {
      busyLock.current = false
      setBusy(null)
    }
  }

  const commit = () => {
    const name = draft.trim()
    if (!name) {
      setDraft(app.name)
      return
    }
    if (name !== app.name) void run('rename', () => onRename(name))
  }

  const locked = busy !== null

  return (
    <li className="category-row" aria-busy={locked}>
      <input
        className="category-name-input"
        type="text"
        value={draft}
        maxLength={MAX_MARKETING_APP_NAME_LENGTH}
        aria-label="نام اپ"
        disabled={locked}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            setDraft(app.name)
            event.currentTarget.blur()
          }
        }}
      />
      <span className="category-count">{toPersianDigits(count)} مخاطب</span>
      <div className="category-actions">
        {confirming ? (
          <>
            <button
              type="button"
              className="button button-danger button-small"
              onClick={() => void run('delete', onDelete)}
              disabled={locked}
              aria-busy={busy === 'delete'}
            >
              {busy === 'delete' ? 'در حال حذف…' : 'حذف'}
            </button>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={() => setConfirming(false)}
              disabled={locked}
            >
              انصراف
            </button>
          </>
        ) : (
          <button
            type="button"
            className="icon-button icon-button-small icon-button-danger"
            onClick={() => setConfirming(true)}
            disabled={locked}
            aria-label={`حذف اپ «${app.name}»`}
          >
            <TrashIcon size={14} />
          </button>
        )}
      </div>
    </li>
  )
}
