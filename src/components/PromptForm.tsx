import { useState, type FormEvent, type KeyboardEvent } from 'react'

interface PromptFormProps {
  initialTitle?: string
  initialContent?: string
  submitLabel: string
  /** Resolves to true when saved. The form stays open on failure. */
  onSubmit: (title: string, content: string) => Promise<boolean>
  onCancel: () => void
}

/** Title (optional) plus a large textarea for a prompt's text. */
export function PromptForm({
  initialTitle = '',
  initialContent = '',
  submitLabel,
  onSubmit,
  onCancel,
}: PromptFormProps) {
  const [title, setTitle] = useState(initialTitle)
  const [content, setContent] = useState(initialContent)
  const [submitting, setSubmitting] = useState(false)

  const canSubmit = content.trim() !== '' && !submitting

  const submit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    const ok = await onSubmit(title.trim(), content)
    if (!ok) setSubmitting(false)
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void submit()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      void submit()
    }
    if (event.key === 'Escape') onCancel()
  }

  return (
    <form className="prompt-form" onSubmit={handleSubmit}>
      <label className="field">
        <span className="field-label">
          عنوان <span className="field-optional">(اختیاری)</span>
        </span>
        <input
          type="text"
          value={title}
          maxLength={120}
          placeholder="مثلاً: طراحی صفحه اصلی"
          disabled={submitting}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>

      <label className="field">
        <span className="field-label">متن پرامپت</span>
        <textarea
          className="prompt-textarea"
          dir="auto"
          value={content}
          rows={12}
          maxLength={50000}
          placeholder="پرامپت را اینجا بنویس..."
          disabled={submitting}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={handleKeyDown}
        />
      </label>

      <div className="prompt-actions">
        <span className="prompt-shortcut">Ctrl + Enter برای ذخیره</span>
        <div className="prompt-buttons">
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={onCancel}
            disabled={submitting}
          >
            انصراف
          </button>
          <button
            type="submit"
            className="button button-primary button-small"
            disabled={!canSubmit}
            aria-busy={submitting}
          >
            {submitting ? 'در حال ذخیره…' : submitLabel}
          </button>
        </div>
      </div>
    </form>
  )
}
