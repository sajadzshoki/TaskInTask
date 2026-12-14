import { useState } from 'react'
import type { Prompt } from '../types'
import { toPersianDigits } from '../taskUtils'
import { PromptCard } from './PromptCard'
import { PromptForm } from './PromptForm'
import { PlusIcon } from './icons'

interface PromptListProps {
  prompts: Prompt[]
  onAdd: (title: string, content: string) => Promise<boolean>
  onUpdate: (promptId: string, title: string, content: string) => Promise<boolean>
  onSetExecuted: (promptId: string, executed: boolean) => Promise<boolean>
  onDelete: (promptId: string) => Promise<boolean>
}

/** All prompts of a task, with a form to add a new one. */
export function PromptList({ prompts, onAdd, onUpdate, onSetExecuted, onDelete }: PromptListProps) {
  const [composing, setComposing] = useState(false)

  return (
    <section className="prompt-section">
      <div className="subsection-header">
        <p className="subsection-title">
          پرامپت‌ها
          {prompts.length > 0 && <span className="subsection-count"> {toPersianDigits(prompts.length)}</span>}
        </p>
        {!composing && (
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={() => setComposing(true)}
          >
            <PlusIcon size={14} />
            <span>افزودن پرامپت</span>
          </button>
        )}
      </div>

      {composing && (
        <div className="prompt-card">
          <PromptForm
            submitLabel="ذخیره پرامپت"
            onSubmit={async (title, content) => {
              const ok = await onAdd(title, content)
              if (ok) setComposing(false)
              return ok
            }}
            onCancel={() => setComposing(false)}
          />
        </div>
      )}

      {prompts.length === 0 && !composing && (
        <p className="prompt-empty">هنوز پرامپتی برای این تسک ننوشته‌ای.</p>
      )}

      {prompts.map((prompt, index) => (
        <PromptCard
          key={prompt.id}
          prompt={prompt}
          // The list is newest first, so the number counts down from the length.
          number={prompts.length - index}
          onUpdate={(title, content) => onUpdate(prompt.id, title, content)}
          onSetExecuted={(executed) => onSetExecuted(prompt.id, executed)}
          onDelete={() => onDelete(prompt.id)}
        />
      ))}
    </section>
  )
}
