import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError, setUnauthorizedHandler, type AuthUser } from '../api'
import { EmptyState } from './EmptyState'
import { AuthScreen } from './AuthScreen'

type SessionStatus = 'checking' | 'anonymous' | 'authenticated' | 'error'

interface SessionValue {
  user: AuthUser | null
  logout: () => Promise<void>
}

const SessionContext = createContext<SessionValue | null>(null)

export function useSession(): SessionValue {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used inside SessionGate')
  return value
}

/**
 * Shows the auth screen until the server confirms a user session. App children
 * render only inside a valid session. The server still checks every API call.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('checking')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [errorMessage, setErrorMessage] = useState('')

  const checkSession = useCallback(async () => {
    setStatus('checking')
    try {
      const result = await api.session.check()
      if (result.authenticated && result.user) {
        setUser(result.user)
        setStatus('authenticated')
      } else {
        setUser(null)
        setStatus('anonymous')
      }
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

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
      setStatus('anonymous')
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.session.logout()
    } catch {
      // Still return to the auth screen.
    }
    setUser(null)
    setStatus('anonymous')
  }, [])

  const value = useMemo(() => ({ user, logout }), [user, logout])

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
    return (
      <AuthScreen
        onAuthenticated={(nextUser) => {
          setUser(nextUser)
          setStatus('authenticated')
        }}
      />
    )
  }

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
