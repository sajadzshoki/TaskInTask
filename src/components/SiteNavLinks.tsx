import { filesHref, marketingHref, projectsHref, tasksHref, todayHref, type AppArea } from '../routing'

const LINKS: { area: AppArea; href: string; label: string }[] = [
  { area: 'today', href: todayHref(), label: 'امروز' },
  { area: 'tasks', href: tasksHref(), label: 'تسک‌ها' },
  { area: 'projects', href: projectsHref(), label: 'پروژه‌ها' },
  { area: 'files', href: filesHref(), label: 'اسناد' },
  { area: 'marketing', href: marketingHref(), label: 'مارکتینگ' },
]

export function SiteNavLinks({ current }: { current: AppArea }) {
  return (
    <nav className="site-nav-links" aria-label="بخش‌ها">
      {LINKS.map((link) => (
        <a
          key={link.area}
          href={link.href}
          className={`site-nav-link${link.area === current ? ' is-active' : ''}`}
          aria-current={link.area === current ? 'page' : undefined}
        >
          {link.label}
        </a>
      ))}
    </nav>
  )
}
