import { useRef, useState, type FormEvent } from 'react'
import { api, ApiError, type AuthUser } from '../api'
import { useTheme } from '../hooks/useTheme'
import { EyeIcon, EyeOffIcon, MoonIcon, SunIcon } from './icons'

type AuthMode = 'login' | 'register' | 'forgot' | 'reset'

const AUTH_ERRORS: Record<string, string> = {
  invalid_credentials: 'شماره یا رمز عبور نادرست است.',
  invalid_password: 'رمز عبور معتبر نیست (حداقل ۶ کاراکتر).',
  invalid_phone: 'شماره موبایل معتبر نیست.',
  invalid_name: 'نام را درست وارد کن.',
  phone_taken: 'این شماره قبلاً ثبت شده است.',
  invalid_otp: 'کد تأیید نادرست است.',
  otp_expired: 'کد منقضی شده؛ دوباره درخواست بده.',
  otp_locked: 'تلاش‌های زیادی انجام شد؛ کمی بعد دوباره امتحان کن.',
  sms_not_configured: 'ارسال پیامک پیکربندی نشده است.',
  sms_failed: 'ارسال پیامک انجام نشد. دوباره تلاش کن.',
  auth_not_configured: 'ورود در حال حاضر در دسترس نیست.',
  network: 'اتصال به سرور برقرار نشد. دوباره تلاش کن.',
}
const FALLBACK_ERROR = 'عملیات انجام نشد. دوباره تلاش کن.'

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const { theme, toggleTheme } = useTheme()
  const [mode, setMode] = useState<AuthMode>('login')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [visible, setVisible] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const phoneRef = useRef<HTMLInputElement>(null)

  const title =
    mode === 'register'
      ? 'ثبت‌نام'
      : mode === 'forgot' || mode === 'reset'
        ? 'بازیابی رمز'
        : 'ورود'

  const message =
    mode === 'register'
      ? 'با شماره موبایل حساب بساز.'
      : mode === 'forgot'
        ? 'شماره موبایل را وارد کن تا کد تأیید برایت پیامک شود.'
        : mode === 'reset'
          ? 'کد پیامک‌شده و رمز جدید را وارد کن.'
          : 'با شماره و رمز عبور وارد شو.'

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setInfo(null)
    setPassword('')
    setCode('')
    setVisible(false)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return

    setSubmitting(true)
    setError(null)
    setInfo(null)
    try {
      if (mode === 'login') {
        const result = await api.session.login({ phone, password })
        onAuthenticated(result.user)
        return
      }
      if (mode === 'register') {
        const result = await api.session.register({ phone, password, name })
        onAuthenticated(result.user)
        return
      }
      if (mode === 'forgot') {
        await api.session.forgot(phone)
        setInfo('اگر این شماره ثبت شده باشد، کد تأیید پیامک می‌شود.')
        setMode('reset')
        setSubmitting(false)
        return
      }
      await api.session.reset({ phone, code, password })
      setInfo('رمز عوض شد. حالا وارد شو.')
      setMode('login')
      setPassword('')
      setCode('')
      setSubmitting(false)
    } catch (err) {
      const errCode = err instanceof ApiError ? err.code : 'unknown'
      setError(AUTH_ERRORS[errCode] ?? FALLBACK_ERROR)
      setSubmitting(false)
      phoneRef.current?.focus()
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-card-header">
          <h1 className="login-title">{title}</h1>
          <button
            type="button"
            className="icon-button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
        <p className="login-message">{message}</p>

        <form className="login-form" onSubmit={(event) => void handleSubmit(event)} aria-busy={submitting} noValidate>
          {mode === 'register' && (
            <div className="field">
              <label className="field-label" htmlFor="auth-name">
                نام
              </label>
              <input
                id="auth-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                maxLength={80}
                required
                disabled={submitting}
              />
            </div>
          )}

          <div className="field">
            <label className="field-label" htmlFor="auth-phone">
              شماره موبایل
            </label>
            <input
              id="auth-phone"
              ref={phoneRef}
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              autoComplete="tel"
              placeholder="09123456789"
              autoFocus
              required
              disabled={submitting || mode === 'reset'}
              aria-invalid={error !== null}
            />
          </div>

          {mode === 'reset' && (
            <div className="field">
              <label className="field-label" htmlFor="auth-code">
                کد تأیید
              </label>
              <input
                id="auth-code"
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                autoComplete="one-time-code"
                required
                disabled={submitting}
              />
            </div>
          )}

          {(mode === 'login' || mode === 'register' || mode === 'reset') && (
            <div className="field">
              <label className="field-label" htmlFor="auth-password">
                {mode === 'reset' ? 'رمز جدید' : 'رمز عبور'}
              </label>
              <div className="password-input">
                <input
                  id="auth-password"
                  type={visible ? 'text' : 'password'}
                  dir="ltr"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  disabled={submitting}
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
          )}

          {error && (
            <p className="error-banner login-error" role="alert">
              {error}
            </p>
          )}
          {info && !error && (
            <p className="login-info" role="status">
              {info}
            </p>
          )}

          <button type="submit" className="button button-primary login-submit" disabled={submitting}>
            {submitting
              ? 'لطفاً صبر کن…'
              : mode === 'register'
                ? 'ثبت‌نام'
                : mode === 'forgot'
                  ? 'ارسال کد'
                  : mode === 'reset'
                    ? 'تغییر رمز'
                    : 'ورود'}
          </button>
        </form>

        <div className="login-switch-stack">
          {mode === 'login' && (
            <>
              <button type="button" className="login-text-button" onClick={() => switchMode('register')}>
                حساب نداری؟ ثبت‌نام
              </button>
              <button type="button" className="login-text-button" onClick={() => switchMode('forgot')}>
                رمز را فراموش کرده‌ای؟
              </button>
            </>
          )}
          {mode === 'register' && (
            <button type="button" className="login-text-button" onClick={() => switchMode('login')}>
              حساب داری؟ ورود
            </button>
          )}
          {(mode === 'forgot' || mode === 'reset') && (
            <button type="button" className="login-text-button" onClick={() => switchMode('login')}>
              بازگشت به ورود
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
