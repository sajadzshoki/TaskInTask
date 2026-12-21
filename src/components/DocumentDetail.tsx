import { useEffect, useState } from 'react'
import { MAX_DOCUMENT_TITLE_LENGTH, type DocumentContent, type DocumentRecord } from '../../shared/documents'
import { api } from '../api'
import {
  base64ToBytes,
  base64ToText,
  documentKind,
  formatBytes,
} from '../documentFiles'
import { downloadFile } from '../exportFiles'
import { copyText } from '../clipboard'
import { fileHref, filesHref } from '../routing'
import { renderMarkdown } from '../markdown'
import { loadDocumentContent } from '../documentContentCache'
import { toPersianDigits } from '../taskUtils'
import { EmptyState } from './EmptyState'
import { TaskListSkeleton } from './TaskListSkeleton'
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  TrashIcon,
} from './icons'

type LoadStatus = 'loading' | 'ready' | 'error'
type MessageTone = 'ok' | 'error'
type MarkdownView = 'preview' | 'source'

const KIND_LABELS = {
  markdown: 'Markdown',
  text: 'متن',
  image: 'تصویر',
  pdf: 'PDF',
  other: 'فایل',
} as const

export function DocumentDetail({
  id,
  documents,
  onRenamed,
  onDeleted,
}: {
  id: string
  documents: DocumentRecord[]
  onRenamed: (document: DocumentRecord) => void
  onDeleted: (id: string) => void
}) {
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [content, setContent] = useState<DocumentContent | null>(null)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [tone, setTone] = useState<MessageTone>('ok')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [markdownView, setMarkdownView] = useState<MarkdownView>('preview')
  const [copied, setCopied] = useState(false)

  const showMessage = (text: string, nextTone: MessageTone) => {
    setTone(nextTone)
    setMessage(text)
  }

  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    setMessage(null)
    setMarkdownView('preview')
    loadDocumentContent(id)
      .then((next) => {
        if (cancelled) return
        setContent(next)
        setTitle(next.title)
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [id])

  useEffect(() => {
    if (!content) {
      setPreviewUrl(null)
      return
    }
    const kind = documentKind(content.originalName, content.mimeType)
    if (kind !== 'image' && kind !== 'pdf') {
      setPreviewUrl(null)
      return
    }
    const bytes = base64ToBytes(content.data)
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: content.mimeType || (kind === 'pdf' ? 'application/pdf' : 'application/octet-stream'),
    })
    const url = URL.createObjectURL(blob)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [content])

  if (status === 'loading') return <TaskListSkeleton />
  if (status === 'error' || !content) {
    return (
      <EmptyState title="سند پیدا نشد" message="ممکن است این سند حذف شده باشد.">
        <a className="button button-secondary" href={filesHref()}>
          بازگشت به اسناد
        </a>
      </EmptyState>
    )
  }

  const kind = documentKind(content.originalName, content.mimeType)
  const text = kind === 'markdown' || kind === 'text' ? base64ToText(content.data) : ''
  const index = documents.findIndex((item) => item.id === content.id)
  const newer = index > 0 ? documents[index - 1] : null
  const older = index >= 0 && index < documents.length - 1 ? documents[index + 1] : null
  const titleChanged = title.trim() !== '' && title.trim() !== content.title

  const download = () => {
    const bytes = base64ToBytes(content.data)
    downloadFile(
      new Blob([bytes.buffer as ArrayBuffer], { type: content.mimeType || 'application/octet-stream' }),
      content.originalName,
    )
  }

  const copy = async () => {
    if (kind === 'markdown' || kind === 'text') {
      const ok = await copyText(text)
      setCopied(ok)
      showMessage(ok ? 'متن کپی شد.' : 'کپی انجام نشد.', ok ? 'ok' : 'error')
      window.setTimeout(() => setCopied(false), 1600)
      return
    }
    if (kind === 'image' && previewUrl) {
      try {
        const blob = await fetch(previewUrl).then((response) => response.blob())
        await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })])
        setCopied(true)
        showMessage('تصویر کپی شد.', 'ok')
        window.setTimeout(() => setCopied(false), 1600)
      } catch {
        showMessage('کپی تصویر در این مرورگر انجام نشد.', 'error')
      }
    }
  }

  const rename = async () => {
    const next = title.trim()
    if (next === '' || next === content.title || busy) return
    setBusy(true)
    try {
      const updated = await api.files.rename(content.id, next)
      setContent({ ...content, ...updated })
      onRenamed(updated)
      showMessage('عنوان ذخیره شد.', 'ok')
    } catch {
      showMessage('تغییر عنوان انجام نشد.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (busy || !window.confirm('این سند حذف شود؟')) return
    setBusy(true)
    try {
      await api.files.remove(content.id)
      onDeleted(content.id)
      window.location.hash = filesHref()
    } catch {
      showMessage('حذف انجام نشد.', 'error')
      setBusy(false)
    }
  }

  return (
    <article className={`file-detail file-detail-${kind}`}>
      <div className="file-detail-nav">
        <a className="button button-secondary button-small" href={filesHref()}>
          <ChevronRightIcon size={15} />
          همه اسناد
        </a>
        <div className="file-detail-neighbors">
          {newer ? (
            <a className="button button-secondary button-small" href={fileHref(newer.id)}>
              <ChevronRightIcon size={15} />
              سند قبلی
            </a>
          ) : (
            <span className="button button-secondary button-small is-disabled">سند قبلی</span>
          )}
          {older ? (
            <a className="button button-secondary button-small" href={fileHref(older.id)}>
              سند بعدی
              <ChevronLeftIcon size={15} />
            </a>
          ) : (
            <span className="button button-secondary button-small is-disabled">سند بعدی</span>
          )}
        </div>
      </div>

      <header className="file-detail-hero">
        <div className="file-detail-hero-text">
          <span className="file-detail-kind">{KIND_LABELS[kind]}</span>
          <h2>{content.title}</h2>
          <p className="file-detail-name" dir="ltr">
            {content.originalName}
          </p>
          <p className="file-detail-meta">
            {content.mimeType || 'نوع نامشخص'} · {toPersianDigits(formatBytes(content.sizeBytes))}
          </p>
        </div>
      </header>

      <div className="file-detail-toolbar">
        <button type="button" className="button button-primary" onClick={download}>
          <DownloadIcon size={15} />
          دانلود
        </button>
        {(kind === 'markdown' || kind === 'text' || kind === 'image') && (
          <button type="button" className="button button-secondary" onClick={() => void copy()}>
            {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
            {copied ? 'کپی شد' : 'کپی'}
          </button>
        )}
        {previewUrl && (
          <a className="button button-secondary" href={previewUrl} target="_blank" rel="noreferrer">
            باز کردن
          </a>
        )}
        <button type="button" className="button button-secondary file-detail-delete" onClick={() => void remove()} disabled={busy}>
          <TrashIcon size={15} />
          حذف
        </button>
      </div>

      <form
        className="file-rename"
        onSubmit={(event) => {
          event.preventDefault()
          void rename()
        }}
      >
        <label>
          عنوان
          <input
            type="text"
            value={title}
            maxLength={MAX_DOCUMENT_TITLE_LENGTH}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <button type="submit" className="button button-primary button-small" disabled={busy || !titleChanged}>
          ذخیره عنوان
        </button>
      </form>

      {message && (
        <p className={tone === 'error' ? 'file-message is-error' : 'file-message'} role="status">
          {message}
        </p>
      )}

      {kind === 'markdown' && (
        <div className="file-view-switch" role="tablist" aria-label="نمایش سند">
          <button
            type="button"
            role="tab"
            aria-selected={markdownView === 'preview'}
            className={markdownView === 'preview' ? 'is-active' : ''}
            onClick={() => setMarkdownView('preview')}
          >
            پیش‌نمایش
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={markdownView === 'source'}
            className={markdownView === 'source' ? 'is-active' : ''}
            onClick={() => setMarkdownView('source')}
          >
            متن خام
          </button>
        </div>
      )}

      {kind === 'markdown' && markdownView === 'preview' && (
        <div
          className="prompt-markdown file-markdown"
          dir="auto"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
        />
      )}
      {((kind === 'markdown' && markdownView === 'source') || kind === 'text') && (
        <pre className="file-source" dir="auto">
          {text}
        </pre>
      )}
      {kind === 'image' && previewUrl && (
        <a className="file-image-frame" href={previewUrl} target="_blank" rel="noreferrer">
          <img className="file-image" src={previewUrl} alt={content.title} />
        </a>
      )}
      {kind === 'pdf' && previewUrl && <iframe className="file-pdf" title={content.title} src={previewUrl} />}
      {kind === 'other' && (
        <div className="file-other">
          <p>برای این نوع فایل پیش‌نمایش نیست.</p>
          <button type="button" className="button button-primary" onClick={download}>
            <DownloadIcon size={15} />
            دانلود فایل
          </button>
        </div>
      )}
    </article>
  )
}
