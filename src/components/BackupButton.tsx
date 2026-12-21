import { useState } from 'react'
import { api, ApiError } from '../api'
import { downloadFile } from '../exportFiles'
import { DownloadIcon, SpinnerIcon } from './icons'

export function BackupButton({ disabled = false }: { disabled?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const download = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const data = await api.backup()
      const date = new Date().toISOString().slice(0, 10)
      downloadFile(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
        `backup-${date}.json`,
      )
    } catch (caught) {
      const tooLarge = caught instanceof ApiError && caught.code === 'backup_too_large'
      setError(tooLarge ? 'پشتیبان کامل برای یک فایل خیلی بزرگ است.' : 'پشتیبان ساخته نشد.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="backup-action">
      <button
        type="button"
        className="button button-secondary button-small"
        onClick={() => void download()}
        disabled={disabled || busy}
        aria-busy={busy}
        title="دانلود پشتیبان کامل حساب"
      >
        {busy ? <SpinnerIcon size={14} /> : <DownloadIcon size={14} />}
        <span className="backup-action-label">{busy ? 'در حال آماده‌سازی…' : 'پشتیبان کامل'}</span>
      </button>
      {error && (
        <span className="backup-action-error" role="alert">
          {error}
        </span>
      )}
    </span>
  )
}
