import { useEffect, useRef, useState, type FormEvent } from 'react'
import { pickCategoryColor } from '../categoryColors'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import type { Category } from '../types'
import { toPersianDigits } from '../taskUtils'
import { SpinnerIcon, TrashIcon, XIcon } from './icons'

interface CategoryManagerModalProps {
  categories: Category[]
  /** Task count per category id. */
  counts: Record<string, number>
  onClose: () => void
  onCreate: (name: string) => Promise<boolean>
  onUpdate: (id: string, patch: Partial<Pick<Category, 'name' | 'color'>>) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
}

export function CategoryManagerModal({
  categories,
  counts,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: CategoryManagerModalProps) {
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

  const countFor = (categoryId: string) => counts[categoryId] ?? 0

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-manager-heading"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="category-manager-heading">مدیریت دسته‌ها</h2>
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
              placeholder="نام دسته جدید، مثلاً پروژه وبلاگ"
              maxLength={60}
              aria-label="نام دسته جدید"
              disabled={submitting}
            />
            <button type="submit" className="button button-primary" disabled={!canCreate} aria-busy={submitting}>
              {submitting ? 'در حال افزودن…' : 'افزودن دسته'}
            </button>
          </form>

          <p className="category-note">
            حذف یک دسته، تسک‌های آن را پاک نمی‌کند؛ آن‌ها بدون دسته می‌شوند.
          </p>

          {categories.length === 0 ? (
            <p className="category-empty">هنوز دسته‌ای نساخته‌ای.</p>
          ) : (
            <ul className="category-list">
              {categories.map((category) => (
                <CategoryRow
                  key={category.id}
                  category={category}
                  count={countFor(category.id)}
                  onRename={(name) => onUpdate(category.id, { name })}
                  onRecolor={() =>
                    onUpdate(category.id, {
                      color: pickCategoryColor(
                        categories.filter((item) => item.id !== category.id).map((item) => item.color),
                      ),
                    })
                  }
                  onDelete={() => onDelete(category.id)}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

interface CategoryRowProps {
  category: Category
  count: number
  onRename: (name: string) => Promise<boolean>
  onRecolor: () => Promise<boolean>
  onDelete: () => Promise<boolean>
}

type RowBusy = null | 'rename' | 'recolor' | 'delete'

function CategoryRow({ category, count, onRename, onRecolor, onDelete }: CategoryRowProps) {
  const [draft, setDraft] = useState(category.name)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState<RowBusy>(null)
  const busyLock = useRef(false)

  useEffect(() => {
    setDraft(category.name)
  }, [category.name])

  const run = async (key: Exclude<RowBusy, null>, action: () => Promise<boolean>) => {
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
      setDraft(category.name)
      return
    }
    if (name !== category.name) void run('rename', () => onRename(name))
  }

  const locked = busy !== null

  return (
    <li className="category-row" aria-busy={locked}>
      <span className="category-swatch" style={{ background: category.color }} aria-hidden="true" />
      <input
        className="category-name-input"
        type="text"
        value={draft}
        maxLength={60}
        aria-label="نام دسته"
        disabled={locked}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            setDraft(category.name)
            event.currentTarget.blur()
          }
        }}
      />
      <span className="category-count">{toPersianDigits(count)} تسک</span>
      <div className="category-actions">
        <button
          type="button"
          className={`button button-secondary button-small${busy === 'recolor' ? ' is-loading' : ''}`}
          onClick={() => void run('recolor', onRecolor)}
          disabled={locked}
          aria-busy={busy === 'recolor'}
          aria-label={`تغییر رنگ «${category.name}»`}
        >
          {busy === 'recolor' ? (
            <>
              <SpinnerIcon size={14} />
              <span>در حال تغییر…</span>
            </>
          ) : (
            'تغییر رنگ'
          )}
        </button>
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
            aria-label={`حذف دسته «${category.name}»`}
          >
            <TrashIcon size={14} />
          </button>
        )}
      </div>
    </li>
  )
}
