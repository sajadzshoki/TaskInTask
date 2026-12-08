/** Placeholder cards shown while the task list loads. */
export function TaskListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul className="task-list task-list-skeleton" aria-busy="true" aria-label="در حال بارگذاری تسک‌ها">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="task-item task-skeleton" aria-hidden="true">
          <div className="skeleton skeleton-title" />
          <div className="skeleton-row">
            <div className="skeleton skeleton-chip" />
            <div className="skeleton skeleton-chip skeleton-chip-short" />
          </div>
          <div className="skeleton-row skeleton-footer">
            <div className="skeleton skeleton-pill" />
            <div className="skeleton skeleton-bar" />
          </div>
        </li>
      ))}
    </ul>
  )
}
