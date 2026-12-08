import { useEffect, useState } from 'react'
import { copyText } from '../clipboard'
import { CheckIcon, CopyIcon } from './icons'

type CopyState = 'idle' | 'copied' | 'failed'

interface CopyButtonProps {
  /** The text to copy. */
  text: string
  /** Accessible name, e.g. "کپی پرامپت ...". */
  label: string
}

/** Copy icon for prompts and subtasks. It shows a check mark for a moment after copying. */
export function CopyButton({ text, label }: CopyButtonProps) {
  const [state, setState] = useState<CopyState>('idle')

  // Reset the feedback after a short moment.
  useEffect(() => {
    if (state === 'idle') return
    const timer = window.setTimeout(() => setState('idle'), 1600)
    return () => window.clearTimeout(timer)
  }, [state])

  const handleCopy = async () => {
    const ok = await copyText(text)
    setState(ok ? 'copied' : 'failed')
  }

  const title = state === 'copied' ? 'کپی شد' : state === 'failed' ? 'کپی نشد' : 'کپی متن'

  return (
    <button
      type="button"
      className={`icon-button icon-button-small copy-button${state === 'copied' ? ' is-copied' : ''}${state === 'failed' ? ' is-failed' : ''}`}
      onClick={() => void handleCopy()}
      aria-label={label}
      title={title}
    >
      {state === 'copied' ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
    </button>
  )
}
