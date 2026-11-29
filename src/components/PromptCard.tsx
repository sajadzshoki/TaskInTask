import { useEffect, useState } from 'react'
import type { Prompt } from '../types'
import { copyText } from '../clipboard'
import { PromptForm } from './PromptForm'
import { CheckIcon, CopyIcon, EditIcon, TrashIcon } from './icons'

interface PromptCardProps {
  prompt: Prompt
  onUpdate: (title: string, content: string) => Promise<boolean>
  onSetExecuted: (executed: boolean) => void
  onDelete: () => void
}

type CopyState = 'idle' | 'copied' | 'failed'

export function PromptCard({ prompt, onUpdate, onSetExecuted, onDelete }: PromptCardProps) {
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [copyState, setCopyState] = useState<CopyState>('idle')

  // Reset the copy feedback after a short moment.
  useEffect(() => {
    if (copyState === 'idle') return
    const timer = window.setTimeout(() => setCopyState('idle'), 1600)
    return () => window.clearTimeout(timer)
  }, [copyState])

  const label = prompt.title || 'بدون عنوان'

  const handleCopy = async () => {
    const ok = await copyText(prompt.content)
    setCopyState(ok ? 'copied' : 'failed')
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

  return (
    <article className={`prompt-card${prompt.executed ? ' prompt-card-executed' : ''}`}>
      <div className="prompt-card-header">
        <p className="prompt-card-title">
          {prompt.title || <span className="prompt-card-untitled">بدون عنوان</span>}
        </p>
        {copyState !== 'idle' && (
          <span className={`copy-status${copyState === 'failed' ? ' copy-status-failed' : ''}`} role="status">
            {copyState === 'copied' ? 'کپی شد' : 'کپی نشد'}
          </span>
        )}
        <label className="prompt-check">
          <input
            type="checkbox"
            checked={prompt.executed}
            onChange={(event) => onSetExecuted(event.target.checked)}
          />
          <span>اجرا شد</span>
        </label>
        <div className="item-actions">
          <button
            type="button"
            className={`icon-button icon-button-small copy-button${copyState === 'copied' ? ' is-copied' : ''}`}
            onClick={() => void handleCopy()}
            aria-label={`کپی پرامپت «${label}»`}
            title="کپی متن پرامپت"
          >
            {copyState === 'copied' ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          </button>
          <button
            type="button"
            className="icon-button icon-button-small"
            onClick={() => setEditing(true)}
            aria-label={`ویرایش پرامپت «${label}»`}
          >
            <EditIcon size={14} />
          </button>
          {confirming ? (
            <>
              <button type="button" className="button button-danger button-small" onClick={onDelete}>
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
              aria-label={`حذف پرامپت «${label}»`}
            >
              <TrashIcon size={14} />
            </button>
          )}
        </div>
      </div>
      <div className="prompt-card-body" dir="auto">
        {prompt.content}
      </div>
    </article>
  )
}
