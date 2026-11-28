import type { CSSProperties } from 'react'
import type { Category, Task } from '../types'
import { toPersianDigits } from '../taskUtils'
import { FolderIcon } from './icons'

interface CategoryBarProps {
  categories: Category[]
  tasks: Task[]
  /** Selected category id, or null for "All". */
  activeId: string | null
  onSelect: (id: string | null) => void
  onManage: () => void
}

export function CategoryBar({ categories, tasks, activeId, onSelect, onManage }: CategoryBarProps) {
  const countFor = (categoryId: string) =>
    tasks.filter((task) => task.categoryId === categoryId).length

  return (
    <div className="category-bar" role="group" aria-label="دسته‌ها">
      <button
        type="button"
        className="chip"
        aria-pressed={activeId === null}
        onClick={() => onSelect(null)}
      >
        <span>همه</span>
        <span className="chip-count">{toPersianDigits(tasks.length)}</span>
      </button>

      {categories.map((category) => (
        <button
          key={category.id}
          type="button"
          className="chip"
          style={{ '--chip-color': category.color } as CSSProperties}
          aria-pressed={activeId === category.id}
          onClick={() => onSelect(category.id)}
        >
          <span className="chip-dot" aria-hidden="true" />
          <span>{category.name}</span>
          <span className="chip-count">{toPersianDigits(countFor(category.id))}</span>
        </button>
      ))}

      <button type="button" className="chip chip-manage" onClick={onManage}>
        <FolderIcon size={14} />
        <span>مدیریت دسته‌ها</span>
      </button>
    </div>
  )
}
