import { useEffect, useId, useState } from 'react'

interface PromptEditorProps {
  prompt: string
  onSave: (prompt: string) => void
}

/** Large textarea for a task's prompt. Changes are saved explicitly. */
export function PromptEditor({ prompt, onSave }: PromptEditorProps) {
  const [draft, setDraft] = useState(prompt)
  const id = useId()
  const dirty = draft !== prompt

  // Pick up the saved value when it changes on the server.
  useEffect(() => {
    setDraft(prompt)
  }, [prompt])

  const save = () => {
    if (dirty) onSave(draft)
  }

  return (
    <section className="prompt-section">
      <div className="prompt-header">
        <label htmlFor={id} className="prompt-label">
          پرامپت
        </label>
        {dirty && <span className="prompt-hint">تغییرات ذخیره نشده</span>}
      </div>
      <textarea
        id={id}
        className="prompt-textarea"
        dir="auto"
        value={draft}
        rows={12}
        maxLength={50000}
        placeholder="پرامپت این تسک را اینجا بنویس..."
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
            event.preventDefault()
            save()
          }
        }}
      />
      <div className="prompt-actions">
        <span className="prompt-shortcut">Ctrl + Enter برای ذخیره</span>
        <button
          type="button"
          className="button button-primary button-small"
          onClick={save}
          disabled={!dirty}
        >
          ذخیره پرامپت
        </button>
      </div>
    </section>
  )
}
