import { useEffect, useRef, useState } from 'react'
import type { DocumentContent, DocumentRecord } from '../../shared/documents'
import { copyText } from '../clipboard'
import {
  base64ToBytes,
  base64ToText,
  documentKind,
  formatBytes,
} from '../documentFiles'
import { loadDocumentContent, peekDocumentContent } from '../documentContentCache'
import { downloadFile } from '../exportFiles'
import { renderMarkdown } from '../markdown'
import { fileHref } from '../routing'
import { toPersianDigits } from '../taskUtils'
import { CheckIcon, CopyIcon, DownloadIcon, EyeIcon } from './icons'

const HOVER_PREVIEW_MS = 1000
const SNIPPET_LINES = 9

const KIND_LABELS = {
  markdown: 'Markdown',
  text: 'متن',
  image: 'تصویر',
  pdf: 'PDF',
  other: 'فایل',
} as const

function blobUrl(content: DocumentContent, kind: ReturnType<typeof documentKind>): string {
  const bytes = base64ToBytes(content.data)
  const type =
    content.mimeType ||
    (kind === 'pdf' ? 'application/pdf' : kind === 'image' ? 'image/png' : 'application/octet-stream')
  return URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type }))
}

function snippetOf(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .slice(0, SNIPPET_LINES)
    .join('\n')
    .trim()
}

export function DocumentCard({ document }: { document: DocumentRecord }) {
  const kind = documentKind(document.originalName, document.mimeType)
  const canCopy = kind === 'markdown' || kind === 'text'
  const wantsSnippet = canCopy
  const [content, setContent] = useState<DocumentContent | null>(() => peekDocumentContent(document.id) ?? null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [busy, setBusy] = useState<'download' | 'copy' | null>(null)
  const [copied, setCopied] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const hoverTimer = useRef<number | null>(null)
  const hovering = useRef(false)

  useEffect(() => {
    if (kind !== 'image' && !wantsSnippet && !previewOpen) return
    let cancelled = false
    void loadDocumentContent(document.id)
      .then((next) => {
        if (!cancelled) setContent(next)
      })
      .catch(() => {
        if (!cancelled) setActionError('بارگذاری فایل انجام نشد.')
      })
    return () => {
      cancelled = true
    }
  }, [document.id, kind, previewOpen, wantsSnippet])

  useEffect(() => {
    if (!content || (kind !== 'image' && kind !== 'pdf')) {
      setPreviewUrl(null)
      return
    }
    const url = blobUrl(content, kind)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [content, kind])

  useEffect(() => {
    return () => {
      if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current)
    }
  }, [])

  const clearHover = () => {
    hovering.current = false
    if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current)
    hoverTimer.current = null
    setPreviewOpen(false)
  }

  const startHover = () => {
    hovering.current = true
    if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => {
      hoverTimer.current = null
      if (hovering.current) setPreviewOpen(true)
    }, HOVER_PREVIEW_MS)
  }

  const withContent = async (action: 'download' | 'copy') => {
    if (busy) return null
    setBusy(action)
    setActionError(null)
    try {
      const next = content ?? (await loadDocumentContent(document.id))
      setContent(next)
      return next
    } catch {
      setActionError('بارگذاری فایل انجام نشد.')
      return null
    } finally {
      setBusy(null)
    }
  }

  const download = async () => {
    const next = await withContent('download')
    if (!next) return
    const bytes = base64ToBytes(next.data)
    downloadFile(
      new Blob([bytes.buffer as ArrayBuffer], { type: next.mimeType || 'application/octet-stream' }),
      next.originalName,
    )
  }

  const copy = async () => {
    const next = await withContent('copy')
    if (!next) return
    const ok = await copyText(base64ToText(next.data))
    setCopied(ok)
    if (!ok) setActionError('کپی انجام نشد.')
    window.setTimeout(() => setCopied(false), 1600)
  }

  const text = content && canCopy ? base64ToText(content.data) : ''
  const snippet = text ? snippetOf(text) : ''

  return (
    <li
      className={`file-card file-card-${kind}${previewOpen ? ' is-previewing' : ''}`}
      onMouseEnter={startHover}
      onMouseLeave={clearHover}
    >
      <div className="file-card-main">
        <a className="file-card-link" href={fileHref(document.id)} aria-label={document.title}>
          <div className="file-card-cover">
            {kind === 'image' && previewUrl ? (
              <img src={previewUrl} alt="" />
            ) : wantsSnippet && snippet ? (
              <pre className="file-card-snippet" dir="auto">
                {snippet}
              </pre>
            ) : (
              <span className="file-card-kind" dir="ltr">
                {KIND_LABELS[kind]}
              </span>
            )}
            <span className="file-card-ext" dir="ltr">
              {extensionOf(document.originalName)}
            </span>
          </div>
          <div className="file-card-body">
            <h3 className="file-card-title">{document.title}</h3>
            <p className="file-card-name" dir="ltr">
              {document.originalName}
            </p>
            <p className="file-card-meta">
              {KIND_LABELS[kind]} · {toPersianDigits(formatBytes(document.sizeBytes))}
            </p>
          </div>
        </a>

        {previewOpen && (
          <div className="file-card-preview" role="dialog" aria-label={`پیش‌نمایش ${document.title}`}>
            <div className="file-card-preview-head">
              <a className="file-card-preview-title" href={fileHref(document.id)}>
                {document.title}
              </a>
              <button type="button" className="button button-secondary button-small" onClick={clearHover}>
                بستن
              </button>
            </div>
            {!content && <p className="file-card-meta">در حال بارگذاری…</p>}
            {content && kind === 'image' && previewUrl && <img src={previewUrl} alt={document.title} />}
            {content && kind === 'pdf' && previewUrl && <iframe title={document.title} src={previewUrl} />}
            {content && kind === 'markdown' && (
              <div
                className="prompt-markdown file-card-markdown-preview"
                dir="auto"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
              />
            )}
            {content && kind === 'text' && <pre dir="auto">{text}</pre>}
            {content && kind === 'other' && <p className="file-card-meta">برای این فایل پیش‌نمایش نیست.</p>}
          </div>
        )}
      </div>

      <div className="file-card-actions">
        <button
          type="button"
          className="file-card-action"
          onClick={() => void download()}
          disabled={busy !== null}
          aria-label={`دانلود ${document.title}`}
        >
          <DownloadIcon size={14} />
          <span>{busy === 'download' ? 'در حال دانلود…' : 'دانلود'}</span>
        </button>
        {canCopy && (
          <button
            type="button"
            className={`file-card-action${copied ? ' is-copied' : ''}`}
            onClick={() => void copy()}
            disabled={busy !== null}
            aria-label={`کپی متن ${document.title}`}
          >
            {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
            <span>{copied ? 'کپی شد' : busy === 'copy' ? 'در حال کپی…' : 'کپی متن'}</span>
          </button>
        )}
        <button
          type="button"
          className="file-card-action"
          onClick={() => setPreviewOpen(true)}
          aria-label={`مشاهده ${document.title}`}
        >
          <EyeIcon size={14} />
          <span>مشاهده</span>
        </button>
      </div>

      {actionError && (
        <p className="file-card-error" role="alert">
          {actionError}
        </p>
      )}
    </li>
  )
}

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.')
  if (index <= 0 || index === name.length - 1) return 'FILE'
  return name.slice(index + 1).toUpperCase()
}
