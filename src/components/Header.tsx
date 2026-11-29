import type { Theme } from '../storage'
import { toPersianDigits, type Progress } from '../taskUtils'
import { LogoutIcon, MoonIcon, RefreshIcon, SunIcon } from './icons'

interface HeaderProps {
  theme: Theme
  onToggleTheme: () => void
  progress: Progress
  onRefresh: () => void
  refreshing: boolean
  onLogout: () => void
}

export function Header({ theme, onToggleTheme, progress, onRefresh, refreshing, onLogout }: HeaderProps) {
  return (
    <header className="app-header">
      <h1 className="app-title">تسک‌های من</h1>
      <div className="header-right">
        {progress.total > 0 && (
          <div
            className="overall-progress"
            title={`${toPersianDigits(progress.completed)} از ${toPersianDigits(progress.total)} مورد انجام شده`}
          >
            <div className="overall-progress-bar">
              <div
                className="overall-progress-fill"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <span className="overall-progress-text">
              {toPersianDigits(progress.percent)}٪
            </span>
          </div>
        )}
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
          aria-label={
            theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'
          }
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
        <button type="button" className="button button-secondary button-small" onClick={onLogout}>
          <LogoutIcon size={14} />
          <span>خروج</span>
        </button>
      </div>
    </header>
  )
}
