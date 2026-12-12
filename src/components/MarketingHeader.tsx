import type { Theme } from '../storage'
import { tasksHref } from '../routing'
import { LogoutIcon, MoonIcon, RefreshIcon, SunIcon } from './icons'

interface MarketingHeaderProps {
  theme: Theme
  onToggleTheme: () => void
  onRefresh: () => void
  refreshing: boolean
  onLogout: () => void
}

export function MarketingHeader({
  theme,
  onToggleTheme,
  onRefresh,
  refreshing,
  onLogout,
}: MarketingHeaderProps) {
  return (
    <header className="app-header">
      <h1 className="app-title">مارکتینگ</h1>
      <div className="header-right">
        <a href={tasksHref()} className="button button-secondary button-small header-nav-link">
          تسک‌ها
        </a>
        <button
          type="button"
          className={`icon-button${refreshing ? ' is-spinning' : ''}`}
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="بارگذاری دوباره اطلاعات"
          aria-busy={refreshing}
          title="بارگذاری دوباره اطلاعات"
        >
          <RefreshIcon />
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
        <button
          type="button"
          className="button button-secondary button-small header-logout"
          onClick={onLogout}
          aria-label="خروج"
        >
          <LogoutIcon size={14} />
          <span className="header-action-label">خروج</span>
        </button>
      </div>
    </header>
  )
}
