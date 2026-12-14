import { useRef, useState } from 'react'
import { MAX_SUBTASK_TITLE_LENGTH, type Subtask } from '../types'
import { CheckIcon, EditIcon, SpinnerIcon, TrashIcon } from './icons'
import { CopyButton } from './CopyButton'

interface SubtaskItemProps {
  subtask: Subtask
  onToggle: () => Promise<boolean>
  onEdit: (title: string) => Promise<boolean>
  onDelete: () => Promise<boolean>
}

type SubtaskBusy = null | 'toggle' | 'edit' | 'delete'

export function SubtaskItem({ subtask, onToggle, onEdit, onDelete }: SubtaskItemProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(subtask.title)
  const [busy, setBusy] = useState<SubtaskBusy>(null)
  const busyLock = useRef(false)

  const run = async (key: Exclude<SubtaskBusy, null>, action: () => Promise<boolean>) => {
    if (busyLock.current) return false
    busyLock.current = true
    setBusy(key)
    try {
      return await action()
    } finally {
      busyLock.current = false
      setBusy(null)
    }
  }

  const startEditing = () => {
    setDraft(subtask.title)
    setEditing(true)
  }

  const commit = () => {
    const trimmed = draft.trim()
    if (!trimmed || trimmed === subtask.title) {
      setEditing(false)
      return
    }
    void run('edit', async () => {
      const ok = await onEdit(trimmed)
      if (ok) setEditing(false)
      else setDraft(subtask.title)
      return ok
    })
  }

  const cancel = () => {
    setDraft(subtask.title)
    setEditing(false)
  }

  const locked = busy !== null

  return (
    <li className={`subtask${subtask.completed ? ' subtask-completed' : ''}`} aria-busy={locked}>
      {editing ? (
        <input
          className="subtask-input subtask-input-editing"
          value={draft}
          maxLength={MAX_SUBTASK_TITLE_LENGTH}
          autoFocus
          disabled={busy === 'edit'}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
            if (event.key === 'Escape') cancel()
          }}
          aria-label="عنوان زیرتسک"
          aria-busy={busy === 'edit'}
        />
      ) : (
        <>
          <label className={`checkbox${busy === 'toggle' ? ' is-busy' : ''}`}>
            <input
              type="checkbox"
              checked={subtask.completed}
              disabled={locked}
              onChange={() => void run('toggle', onToggle)}
              aria-busy={busy === 'toggle'}
              aria-label={
                subtask.completed
                  ? `علامت کردن «${subtask.title}» به‌عنوان فعال`
                  : `علامت کردن «${subtask.title}» به‌عنوان انجام‌شده`
              }
            />
            <span className="checkbox-box" aria-hidden="true">
              {busy === 'toggle' ? <SpinnerIcon size={12} /> : subtask.completed && <CheckIcon size={12} />}
            </span>
          </label>
          <span className="subtask-title">{subtask.title}</span>
          <div className="item-actions">
            <CopyButton text={subtask.title} label={`کپی زیرتسک «${subtask.title}»`} />
            <button
              type="button"
              className="icon-button icon-button-small"
              onClick={startEditing}
              disabled={locked}
              aria-label={`ویرایش زیرتسک «${subtask.title}»`}
            >
              <EditIcon size={14} />
            </button>
            <button
              type="button"
              className={`icon-button icon-button-small icon-button-danger${busy === 'delete' ? ' is-spinning' : ''}`}
              onClick={() => void run('delete', onDelete)}
              disabled={locked}
              aria-busy={busy === 'delete'}
              aria-label={`حذف زیرتسک «${subtask.title}»`}
            >
              {busy === 'delete' ? <SpinnerIcon size={14} /> : <TrashIcon size={14} />}
            </button>
          </div>
        </>
      )}
    </li>
  )
}
