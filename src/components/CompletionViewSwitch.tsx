export type CompletionView = 'incomplete' | 'all'

interface CompletionViewSwitchProps {
  value: CompletionView
  onChange: (value: CompletionView) => void
}

/** Segmented control: unfinished tasks vs everything. Purely client-side; does not refetch. */
export function CompletionViewSwitch({ value, onChange }: CompletionViewSwitchProps) {
  return (
    <div className="completion-switch" role="group" aria-label="محدوده نمایش تسک‌ها">
      <button
        type="button"
        className={`completion-switch-option${value === 'incomplete' ? ' is-active' : ''}`}
        aria-pressed={value === 'incomplete'}
        onClick={() => onChange('incomplete')}
      >
        تکمیل‌نشده‌ها
      </button>
      <button
        type="button"
        className={`completion-switch-option${value === 'all' ? ' is-active' : ''}`}
        aria-pressed={value === 'all'}
        onClick={() => onChange('all')}
      >
        همه
      </button>
    </div>
  )
}
