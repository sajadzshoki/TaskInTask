import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toPersianDigits } from '../taskUtils'
import { BellIcon } from './icons'

const TIMER_STORAGE_KEY = 'personal-task-manager-timer-v1'
const MAX_MINUTES = 24 * 60

type TimerSnapshot = { endsAt: number } | { ringing: true }

function readTimer(): TimerSnapshot | null {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as TimerSnapshot
    if (parsed && 'endsAt' in parsed && typeof parsed.endsAt === 'number' && Number.isFinite(parsed.endsAt)) {
      return parsed
    }
    if (parsed && 'ringing' in parsed && parsed.ringing) return { ringing: true }
  } catch {
    // Ignore a broken local value and start idle.
  }
  return null
}

function writeTimer(value: TimerSnapshot | null): void {
  try {
    if (!value) localStorage.removeItem(TIMER_STORAGE_KEY)
    else localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(value))
  } catch {
    // The in-memory timer still runs if storage is unavailable.
  }
}

function formatTehranClock(now: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tehran',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(now))
  const hour = parts.find((part) => part.type === 'hour')?.value ?? '00'
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '00'
  const second = parts.find((part) => part.type === 'second')?.value ?? '00'
  return toPersianDigits(`${hour}:${minute}:${second}`)
}

function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return toPersianDigits(`${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`)
}

function createRinger() {
  let context: AudioContext | null = null
  let intervalId: number | null = null

  function ensureContext(): AudioContext | null {
    const AudioContextClass = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioContextClass) return null
    if (!context) context = new AudioContextClass()
    if (context.state === 'suspended') void context.resume()
    return context
  }

  function beep() {
    const audio = ensureContext()
    if (!audio) return
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.14, audio.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.22)
    oscillator.connect(gain)
    gain.connect(audio.destination)
    oscillator.start()
    oscillator.stop(audio.currentTime + 0.24)
  }

  return {
    unlock() {
      ensureContext()
    },
    start() {
      if (intervalId != null) return
      beep()
      intervalId = window.setInterval(beep, 700)
    },
    stop() {
      if (intervalId != null) window.clearInterval(intervalId)
      intervalId = null
      if (context) {
        void context.close()
        context = null
      }
    },
  }
}

export function AppFooter() {
  const [now, setNow] = useState(() => Date.now())
  const [minutesInput, setMinutesInput] = useState('10')
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [ringing, setRinging] = useState(false)
  const ringerRef = useRef<ReturnType<typeof createRinger> | null>(null)

  if (!ringerRef.current) ringerRef.current = createRinger()

  useEffect(() => {
    const snapshot = readTimer()
    if (snapshot && 'ringing' in snapshot) {
      setRinging(true)
    } else if (snapshot && 'endsAt' in snapshot) {
      if (snapshot.endsAt <= Date.now()) {
        setRinging(true)
        writeTimer({ ringing: true })
      } else {
        setEndsAt(snapshot.endsAt)
      }
    }
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (endsAt == null || ringing) return
    if (now < endsAt) return
    setEndsAt(null)
    setRinging(true)
    writeTimer({ ringing: true })
  }, [endsAt, now, ringing])

  useEffect(() => {
    if (!ringing) return
    ringerRef.current?.start()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') silenceTimer()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      ringerRef.current?.stop()
    }
  }, [ringing])

  useEffect(() => {
    return () => ringerRef.current?.stop()
  }, [])

  function startTimer(event: FormEvent) {
    event.preventDefault()
    const minutes = Number(minutesInput)
    if (!Number.isFinite(minutes) || minutes <= 0 || minutes > MAX_MINUTES) return
    ringerRef.current?.unlock()
    const nextEndsAt = Date.now() + minutes * 60_000
    setRinging(false)
    setEndsAt(nextEndsAt)
    writeTimer({ endsAt: nextEndsAt })
  }

  function cancelTimer() {
    setEndsAt(null)
    writeTimer(null)
  }

  function silenceTimer() {
    ringerRef.current?.stop()
    setRinging(false)
    setEndsAt(null)
    writeTimer(null)
  }

  const remaining = endsAt != null ? Math.max(0, endsAt - now) : 0
  const running = endsAt != null && !ringing

  return (
    <>
      <footer className="app-footer" aria-label="ساعت و تایمر">
        <div className="app-footer-inner">
          <time className="app-footer-clock" dateTime={new Date(now).toISOString()} title="ساعت تهران">
            <span className="app-footer-label">تهران</span>
            <span>{formatTehranClock(now)}</span>
          </time>

          {ringing ? (
            <button type="button" className="app-footer-ring" onClick={silenceTimer}>
              <BellIcon size={14} />
              زنگ تایمر
            </button>
          ) : running ? (
            <div className="app-footer-timer is-running">
              <BellIcon size={14} />
              <span className="app-footer-remaining" aria-live="polite">
                {formatRemaining(remaining)}
              </span>
              <button type="button" className="app-footer-action" onClick={cancelTimer}>
                لغو
              </button>
            </div>
          ) : (
            <form className="app-footer-timer" onSubmit={startTimer}>
              <label className="app-footer-timer-label">
                <BellIcon size={14} />
                <span className="visually-hidden">مدت تایمر به دقیقه</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_MINUTES}
                  step={1}
                  dir="ltr"
                  value={minutesInput}
                  onChange={(event) => setMinutesInput(event.target.value)}
                  aria-label="مدت تایمر به دقیقه"
                />
                <span>دقیقه</span>
              </label>
              <button type="submit" className="app-footer-action">
                شروع
              </button>
            </form>
          )}
        </div>
      </footer>

      {ringing && (
        <div className="modal-overlay timer-alarm-overlay" role="presentation">
          <div className="modal timer-alarm-modal" role="alertdialog" aria-modal="true" aria-labelledby="timer-alarm-title">
            <div className="modal-header">
              <h2 id="timer-alarm-title">زمان تایمر تمام شد</h2>
            </div>
            <div className="modal-body">
              <p className="timer-alarm-copy">تایمر به پایان رسید. برای خاموش کردن زنگ، دکمه را بزن.</p>
            </div>
            <div className="modal-actions">
              <button type="button" className="button button-primary" onClick={silenceTimer} autoFocus>
                خاموش کردن
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
