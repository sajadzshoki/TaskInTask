import type { CSSProperties } from 'react'

interface ProjectCoverProps {
  src: string
  name: string
  color?: string
  className?: string
}

/** Cover image, or a coloured placeholder with the first letter of the project name. */
export function ProjectCover({ src, name, color, className = '' }: ProjectCoverProps) {
  if (src) {
    return <img className={`project-cover ${className}`} src={src} alt={`کاور ${name}`} loading="lazy" />
  }
  const letter = Array.from(name.trim())[0] ?? '؟'
  return (
    <div
      className={`project-cover project-cover-placeholder ${className}`}
      style={{ '--cover-color': color ?? 'var(--accent)' } as CSSProperties}
      aria-hidden="true"
    >
      <span>{letter}</span>
    </div>
  )
}
