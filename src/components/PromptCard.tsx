import { useRef, useState } from 'react'
import type { Prompt } from '../types'
import { renderMarkdown } from '../markdown'
import { toPersianDigits } from '../taskUtils'
import { CopyButton } from './CopyButton'
import { PromptForm } from './PromptForm'
import { EditIcon, TrashIcon } from './icons'

interface PromptCardProps {
  prompt: Prompt
  /** Shown as the prompt's automatic number, counted from the oldest prompt. */
  number: number
  onUpdate: (title: string, content: string) => Promise<boolean>
  onSetExecuted: (executed: boolean) => Promise<boolean>
  onDelete: () => Promise<boolean>
}

type View = 'text' | 'preview'
type PromptBusy = null | 'executed' | 'delete'

export function PromptCard({ prompt, number, onUpdate, onSetExecuted, onDelete }: PromptCardProps) {
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState<PromptBusy>(null)
  const busyLock = useRef(false)
  // Plain text is the default view. Markdown preview is opt-in for each open card.
  const [view, setView] = useState<View>('text')

  const label = prompt.title || `پرامپت ${toPersianDigits(number)}`

  const run = async (key: Exclude<PromptBusy, null>, action: () => Promise<boolean>) => {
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

  if (editing) {
    return (
      <div className="prompt-card">
        <PromptForm
          initialTitle={prompt.title}
          initialContent={prompt.content}
          submitLabel="ذخیره تغییرات"
          onSubmit={async (title, content) => {
            const ok = await onUpdate(title, content)
            if (ok) setEditing(false)
            return ok
          }}
          onCancel={() => setEditing(false)}
        />
      </div>
    )
  }

  const locked = busy !== null

  return (
    <article className={`prompt-card${prompt.executed ? ' prompt-card-executed' : ''}`} aria-busy={locked}>
      <div className="prompt-card-header">
        <span className="prompt-number" aria-label={`شماره ${toPersianDigits(number)}`}>
          {toPersianDigits(number)}
        </span>
        <p className="prompt-card-title">
          {prompt.title || <span className="prompt-card-untitled">بدون عنوان</span>}
        </p>
        <label className={`prompt-check${busy === 'executed' ? ' is-busy' : ''}`}>
          <input
            type="checkbox"
            checked={prompt.executed}
            disabled={locked}
            aria-busy={busy === 'executed'}
            onChange={(event) => void run('executed', () => onSetExecuted(event.target.checked))}
          />
          <span>{busy === 'executed' ? 'در حال ذخیره…' : 'اجرا شد'}</span>
        </label>
        <div className="item-actions">
          <CopyButton text={prompt.content} label={`کپی پرامپت «${label}»`} />
          <button
            type="button"
            className="icon-button icon-button-small"
            onClick={() => setEditing(true)}
            disabled={locked}
            aria-label={`ویرایش پرامپت «${label}»`}
          >
            <EditIcon size={14} />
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
              aria-label={`حذف پرامپت «${label}»`}
            >
              <TrashIcon size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="prompt-view-toggle" role="group" aria-label="نمایش متن پرامپت">
        <button
          type="button"
          className="view-toggle-button"
          aria-pressed={view === 'text'}
          onClick={() => setView('text')}
        >
          متن ساده
        </button>
        <button
          type="button"
          className="view-toggle-button"
          aria-pressed={view === 'preview'}
          onClick={() => setView('preview')}
        >
          پیش‌نمایش
        </button>
      </div>

      {view === 'text' ? (
        <div className="prompt-card-body" dir="auto">
          {prompt.content}
        </div>
      ) : (
        <div
          className="prompt-card-body prompt-markdown"
          dir="auto"
          // Generated by renderMarkdown with raw HTML disabled.
          dangerouslySetInnerHTML={{ __html: renderMarkdown(prompt.content) }}
        />
      )}
    </article>
  )
}
