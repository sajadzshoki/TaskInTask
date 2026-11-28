import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError, setUnauthorizedHandler } from '../api'
import { EmptyState } from './EmptyState'
import { LoginScreen } from './LoginScreen'

type SessionStatus = 'checking' | 'anonymous' | 'authenticated' | 'error'

interface SessionValue {
  logout: () => Promise<void>
}

const SessionContext = createContext<SessionValue | null>(null)

export function useSession(): SessionValue {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used inside SessionGate')
  return value
}

/**
 * Shows the password screen until the server confirms a session. The app's
 * children are rendered only inside a valid session, so no data is requested
 * before login. The server still checks every API request on its own.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('checking')
  const [errorMessage, setErrorMessage] = useState('')

  const checkSession = useCallback(async () => {
    setStatus('checking')
    try {
      const { authenticated } = await api.session.check()
      setStatus(authenticated ? 'authenticated' : 'anonymous')
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError && error.code === 'auth_not_configured'
          ? 'ورود در حال حاضر در دسترس نیست.'
          : 'اتصال به سرور برقرار نشد. دوباره تلاش کن.',
      )
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    void checkSession()
  }, [checkSession])

  // A 401 from any API call means the session has ended: show the password screen again.
  useEffect(() => {
    setUnauthorizedHandler(() => setStatus('anonymous'))
    return () => setUnauthorizedHandler(null)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.session.logout()
    } catch {
      // Still return to the password screen. The server session expires on its own.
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
    return <LoginScreen onAuthenticated={() => setStatus('authenticated')} />
  }

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
