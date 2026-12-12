import { useEffect, useState, type FormEvent } from 'react'
import { pickCategoryColor } from '../categoryColors'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import type { Category } from '../types'
import { toPersianDigits } from '../taskUtils'
import { TrashIcon, XIcon } from './icons'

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
    if (!name) return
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
          <form className="category-create" onSubmit={handleCreate}>
            <input
              type="text"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="نام دسته جدید، مثلاً پروژه وبلاگ"
              maxLength={60}
              aria-label="نام دسته جدید"
            />
            <button type="submit" className="button button-primary" disabled={!canCreate}>
              افزودن دسته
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

function CategoryRow({ category, count, onRename, onRecolor, onDelete }: CategoryRowProps) {
  const [draft, setDraft] = useState(category.name)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    setDraft(category.name)
  }, [category.name])

  const commit = () => {
    const name = draft.trim()
    if (!name) {
      setDraft(category.name)
      return
    }
    if (name !== category.name) void onRename(name)
  }

  return (
    <li className="category-row">
      <span className="category-swatch" style={{ background: category.color }} aria-hidden="true" />
      <input
        className="category-name-input"
        type="text"
        value={draft}
        maxLength={60}
        aria-label="نام دسته"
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
          className="button button-secondary button-small"
          onClick={() => void onRecolor()}
          aria-label={`تغییر رنگ «${category.name}»`}
        >
          تغییر رنگ
        </button>
        {confirming ? (
          <>
            <button
              type="button"
              className="button button-danger button-small"
              onClick={() => void onDelete()}
            >
              حذف
            </button>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={() => setConfirming(false)}
            >
              انصراف
            </button>
          </>
        ) : (
          <button
            type="button"
            className="icon-button icon-button-small icon-button-danger"
            onClick={() => setConfirming(true)}
            aria-label={`حذف دسته «${category.name}»`}
          >
            <TrashIcon size={14} />
          </button>
        )}
      </div>
    </li>
  )
}
