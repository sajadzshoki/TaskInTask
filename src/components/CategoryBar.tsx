import { useRef, useState, type CSSProperties, type DragEvent } from 'react'
import type { Category } from '../types'
import { toPersianDigits } from '../taskUtils'
import { FolderIcon } from './icons'

interface CategoryBarProps {
  categories: Category[]
  /** Task count per category id. */
  counts: Record<string, number>
  /** Number of tasks across all categories. */
  total: number
  /** Selected category id, or null for "All". */
  activeId: string | null
  onSelect: (id: string | null) => void
  onManage: () => void
  /** Called with every category id in the new order. */
  onReorder: (ids: string[]) => void
}

/** Moves the item at `from` so it lands at index `to`. */
function moveItem<T>(items: T[], from: number, to: number): T[] {
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/** Right-side category sidebar. "All" and manage stay fixed; category rows can be dragged into a new order. */
export function CategoryBar({
  categories,
  counts,
  total,
  activeId,
  onSelect,
  onManage,
  onReorder,
}: CategoryBarProps) {
  // A ref is read by dragover, which can fire before the next render.
  const draggedIdRef = useRef<string | null>(null)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropTargetId, setDropTargetId] = useState<string | null>(null)

  const reset = () => {
    draggedIdRef.current = null
    setDraggedId(null)
    setDropTargetId(null)
  }

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, id: string) => {
    draggedIdRef.current = id
    setDraggedId(id)
    event.dataTransfer.effectAllowed = 'move'
    // Firefox only starts a drag when some data is set.
    event.dataTransfer.setData('text/plain', id)
  }

  const handleDragOver = (event: DragEvent<HTMLButtonElement>, id: string) => {
    const dragged = draggedIdRef.current
    if (dragged === null || dragged === id) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setDropTargetId(id)
  }

  const handleDrop = (event: DragEvent<HTMLButtonElement>, targetId: string) => {
    event.preventDefault()
    const dragged = draggedIdRef.current
    reset()
    if (dragged === null || dragged === targetId) return
    const ids = categories.map((category) => category.id)
    const from = ids.indexOf(dragged)
    const to = ids.indexOf(targetId)
    if (from === -1 || to === -1) return
    onReorder(moveItem(ids, from, to))
  }

  return (
    <aside className="category-sidebar" aria-label="دسته‌ها">
      <div className="category-sidebar-head">
        <h2 className="category-sidebar-title">دسته‌ها</h2>
      </div>

      <div className="category-bar" role="group" aria-label="فهرست دسته‌ها">
        <button
          type="button"
          className="chip"
          aria-pressed={activeId === null}
          onClick={() => onSelect(null)}
        >
          <span>همه</span>
          <span className="chip-count">{toPersianDigits(total)}</span>
        </button>

        {categories.map((category) => {
          const classes = [
            'chip',
            'chip-sortable',
            draggedId === category.id && 'is-dragging',
            dropTargetId === category.id && 'is-drop-target',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <button
              key={category.id}
              type="button"
              className={classes}
              style={{ '--chip-color': category.color } as CSSProperties}
              aria-pressed={activeId === category.id}
              onClick={() => onSelect(category.id)}
              draggable
              onDragStart={(event) => handleDragStart(event, category.id)}
              onDragOver={(event) => handleDragOver(event, category.id)}
              onDragLeave={() => setDropTargetId((current) => (current === category.id ? null : current))}
              onDrop={(event) => handleDrop(event, category.id)}
              onDragEnd={reset}
              title="برای تغییر ترتیب، بکش و رها کن"
            >
              <span className="chip-dot" aria-hidden="true" />
              <span className="chip-label">{category.name}</span>
              <span className="chip-count">{toPersianDigits(counts[category.id] ?? 0)}</span>
            </button>
          )
        })}
      </div>

      <button type="button" className="chip chip-manage" onClick={onManage}>
        <FolderIcon size={14} />
        <span>مدیریت دسته‌ها</span>
      </button>
    </aside>
  )
}
