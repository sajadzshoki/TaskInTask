import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError, setMarketingUnauthorizedHandler } from '../api'
import { EmptyState } from './EmptyState'
import { MarketingLoginScreen } from './MarketingLoginScreen'

type SessionStatus = 'checking' | 'anonymous' | 'authenticated' | 'error'

interface MarketingSessionValue {
  logout: () => Promise<void>
}

const MarketingSessionContext = createContext<MarketingSessionValue | null>(null)

export function useMarketingSession(): MarketingSessionValue {
  const value = useContext(MarketingSessionContext)
  if (!value) throw new Error('useMarketingSession must be used inside MarketingSessionGate')
  return value
}

/**
 * Shows the marketing password screen until the server confirms a marketing
 * session. Independent from the task-manager session.
 */
export function MarketingSessionGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('checking')
  const [errorMessage, setErrorMessage] = useState('')

  const checkSession = useCallback(async () => {
    setStatus('checking')
    try {
      const { authenticated } = await api.marketing.session.check()
      setStatus(authenticated ? 'authenticated' : 'anonymous')
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError && error.code === 'auth_not_configured'
          ? 'ورود مارکتینگ در حال حاضر در دسترس نیست.'
          : 'اتصال به سرور برقرار نشد. دوباره تلاش کن.',
      )
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    void checkSession()
  }, [checkSession])

  useEffect(() => {
    setMarketingUnauthorizedHandler(() => setStatus('anonymous'))
    return () => setMarketingUnauthorizedHandler(null)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.marketing.session.logout()
    } catch {
      // Still return to the password screen.
    }
    setStatus('anonymous')
  }, [])

  const value = useMemo(() => ({ logout }), [logout])

  if (status === 'checking') {
    return (
      <div className="login-screen">
        <EmptyState title="در حال بارگذاری…" />
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="login-screen">
        <EmptyState title="بررسی ورود انجام نشد" message={errorMessage}>
          <button type="button" className="button button-secondary" onClick={() => void checkSession()}>
            تلاش دوباره
          </button>
        </EmptyState>
      </div>
    )
  }

  if (status === 'anonymous') {
    return <MarketingLoginScreen onAuthenticated={() => setStatus('authenticated')} />
  }

  return (
    <MarketingSessionContext.Provider value={value}>{children}</MarketingSessionContext.Provider>
  )
}
