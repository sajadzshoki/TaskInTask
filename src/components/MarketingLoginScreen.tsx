import { useRef, useState, type FormEvent } from 'react'
import { api, ApiError } from '../api'
import { useTheme } from '../hooks/useTheme'
import { tasksHref } from '../routing'
import { EyeIcon, EyeOffIcon, MoonIcon, SunIcon } from './icons'

const LOGIN_ERRORS: Record<string, string> = {
  invalid_password: 'رمز عبور نادرست است. دوباره تلاش کن.',
  auth_not_configured: 'ورود مارکتینگ در حال حاضر در دسترس نیست.',
  network: 'اتصال به سرور برقرار نشد. دوباره تلاش کن.',
}
const FALLBACK_ERROR = 'ورود انجام نشد. دوباره تلاش کن.'

interface MarketingLoginScreenProps {
  onAuthenticated: () => void
}

export function MarketingLoginScreen({ onAuthenticated }: MarketingLoginScreenProps) {
  const { theme, toggleTheme } = useTheme()
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    if (password === '') {
      setError('رمز عبور را وارد کن.')
      inputRef.current?.focus()
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await api.marketing.session.login(password)
      onAuthenticated()
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'unknown'
      setError(LOGIN_ERRORS[code] ?? FALLBACK_ERROR)
      setSubmitting(false)
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-card-header">
          <h1 className="login-title">مارکتینگ</h1>
          <button
            type="button"
            className="icon-button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
        <p className="login-message">برای ورود به بخش مارکتینگ، رمز جداگانه را وارد کن.</p>

        <form className="login-form" onSubmit={handleSubmit} aria-busy={submitting} noValidate>
          <div className="field">
            <label className="field-label" htmlFor="marketing-login-password">
              رمز عبور مارکتینگ
            </label>
            <div className="password-input">
              <input
                id="marketing-login-password"
                ref={inputRef}
                type={visible ? 'text' : 'password'}
                dir="ltr"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                autoFocus
                required
                disabled={submitting}
                aria-invalid={error !== null}
                aria-describedby={error ? 'marketing-login-error' : undefined}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setVisible((current) => !current)}
                aria-label="نمایش رمز عبور"
                aria-pressed={visible}
              >
                {visible ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <p id="marketing-login-error" className="error-banner login-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="button button-primary login-submit" disabled={submitting}>
            {submitting ? 'در حال ورود…' : 'ورود'}
          </button>
        </form>

        <p className="login-switch">
          <a href={tasksHref()}>بازگشت به تسک‌ها</a>
        </p>
      </div>
    </div>
  )
}
