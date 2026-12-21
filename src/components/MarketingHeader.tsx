import { useState } from 'react'
import type { Theme } from '../storage'
import { BackupButton } from './BackupButton'
import { LogoutIcon, MoonIcon, RefreshIcon, SpinnerIcon, SunIcon } from './icons'
import { SiteNavLinks } from './SiteNavLinks'

interface MarketingHeaderProps {
  theme: Theme
  onToggleTheme: () => void
  onRefresh: () => void
  refreshing: boolean
  onLogout: () => Promise<void>
}

export function MarketingHeader({
  theme,
  onToggleTheme,
  onRefresh,
  refreshing,
  onLogout,
}: MarketingHeaderProps) {
  const [loggingOut, setLoggingOut] = useState(false)

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await onLogout()
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <header className="site-nav">
      <div className="site-nav-inner">
        <div className="site-nav-brand">
          <h1 className="site-nav-title">مارکتینگ</h1>
          <SiteNavLinks current="marketing" />
        </div>

        <div className="site-nav-actions">
          <BackupButton disabled={loggingOut} />
          <button
            type="button"
            className={`icon-button${refreshing ? ' is-spinning' : ''}`}
            onClick={onRefresh}
            disabled={refreshing || loggingOut}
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
            disabled={loggingOut}
            aria-label={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <button
            type="button"
            className={`button button-secondary button-small site-nav-logout${loggingOut ? ' is-loading' : ''}`}
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            aria-busy={loggingOut}
            aria-label="خروج"
          >
            {loggingOut ? <SpinnerIcon size={14} /> : <LogoutIcon size={14} />}
            <span className="site-nav-logout-label">{loggingOut ? 'در حال خروج…' : 'خروج'}</span>
          </button>
        </div>
      </div>
    </header>
  )
}
