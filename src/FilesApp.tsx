import { useCallback, useEffect, useMemo, useState } from 'react'
import { MAX_DOCUMENT_BYTES, MAX_DOCUMENT_TITLE_LENGTH, type DocumentContent, type DocumentRecord } from '../shared/documents'
import { api, ApiError } from './api'
import { CACHE_KEYS, peekCache } from './dataCache'
import {
  assertDocumentSize,
  base64ToBytes,
  base64ToText,
  documentKind,
  formatBytes,
  readFileAsBase64,
} from './documentFiles'
import { downloadFile } from './exportFiles'
import { copyText } from './clipboard'
import { fileHref, filesHref, getFileId } from './routing'
import { renderMarkdown } from './markdown'
import { useSession } from './components/SessionGate'
import { useTheme } from './hooks/useTheme'
import { PageHeader } from './components/PageHeader'
import { EmptyState } from './components/EmptyState'
import { SearchBar } from './components/SearchBar'
import { TaskListSkeleton } from './components/TaskListSkeleton'
import { DocumentCard } from './components/DocumentCard'
import { forgetDocumentContent, rememberDocumentTitle } from './documentContentCache'
import { CopyIcon, DownloadIcon, PlusIcon, TrashIcon } from './components/icons'

type LoadStatus = 'loading' | 'ready' | 'error'

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const update = () => setHash(window.location.hash)
    window.addEventListener('hashchange', update)
    window.addEventListener('popstate', update)
    return () => {
      window.removeEventListener('hashchange', update)
      window.removeEventListener('popstate', update)
    }
  }, [])
  return hash
}

export function FilesApp() {
  const { theme, toggleTheme } = useTheme()
  const { logout } = useSession()
  const fileId = getFileId(useHash())
  const cached = peekCache<DocumentRecord[]>(CACHE_KEYS.documents)
  const [status, setStatus] = useState<LoadStatus>(cached ? 'ready' : 'loading')
  const [documents, setDocuments] = useState<DocumentRecord[]>(cached ?? [])
  const [search, setSearch] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')

  const load = useCallback(async (force = false): Promise<boolean> => {
    try {
      setDocuments(await api.files.list(force))
      return true
    } catch {
      return false
    }
  }, [])

  useEffect(() => {
    void load().then((ok) => setStatus(ok ? 'ready' : 'error'))
  }, [load])

  const refresh = async () => {
    setRefreshing(true)
    const ok = await load(true)
    setRefreshing(false)
    setStatus(ok ? 'ready' : 'error')
    setError(ok ? null : 'بارگذاری دوباره انجام نشد. اتصال را بررسی کن و دوباره تلاش کن.')
  }

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return documents
    return documents.filter((item) =>
      `${item.title}\n${item.originalName}`.toLocaleLowerCase().includes(query),
    )
  }, [documents, search])

  const pickFile = (file: File | undefined) => {
    if (!file) return
    try {
      assertDocumentSize(file)
      setPendingFile(file)
      setTitle(file.name.slice(0, MAX_DOCUMENT_TITLE_LENGTH))
      setError(null)
    } catch {
      setError(`حجم فایل باید کمتر از ${Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024))} مگابایت باشد.`)
    }
  }

  const upload = async () => {
    if (!pendingFile || uploading) return
    const nextTitle = title.trim()
    if (nextTitle === '') {
      setError('عنوان سند را بنویس.')
      return
    }
    setUploading(true)
    setError(null)
    try {
      const data = await readFileAsBase64(pendingFile)
      const created = await api.files.create({
        title: nextTitle,
        originalName: pendingFile.name.slice(0, 255),
        mimeType: pendingFile.type.slice(0, 120),
        data,
      })
      setDocuments((current) => [created, ...current.filter((item) => item.id !== created.id)])
      setPendingFile(null)
      setTitle('')
      window.location.hash = fileHref(created.id)
    } catch (caught) {
      const tooLarge = caught instanceof ApiError && (caught.status === 413 || caught.code === 'file_too_large')
      setError(tooLarge ? 'حجم فایل بیشتر از حد مجاز است.' : 'آپلود انجام نشد. دوباره تلاش کن.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="app">
      <PageHeader
        title="اسناد"
        area="files"
        theme={theme}
        onToggleTheme={toggleTheme}
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        onLogout={logout}
      />
      <main className="app-main">
        <div className="app-content">
          {error && (
            <p className="today-error" role="alert">
              {error}
            </p>
          )}
          {fileId ? (
            <DocumentDetail
              id={fileId}
              onRenamed={(updated) => {
                rememberDocumentTitle(updated.id, updated.title)
                setDocuments((current) => current.map((item) => (item.id === updated.id ? updated : item)))
              }}
              onDeleted={(id) => {
                forgetDocumentContent(id)
                setDocuments((current) => current.filter((item) => item.id !== id))
              }}
            />
          ) : (
            <>
              <div className="toolbar">
                <SearchBar value={search} onChange={setSearch} placeholder="جستجوی اسناد..." label="جستجوی اسناد" />
                <label className="button button-primary file-upload-button">
                  <PlusIcon size={16} />
                  <span>آپلود فایل</span>
                  <input
                    type="file"
                    hidden
                    onChange={(event) => {
                      pickFile(event.target.files?.[0])
                      event.target.value = ''
                    }}
                  />
                </label>
              </div>

              {pendingFile && (
                <form
                  className="file-upload-form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void upload()
                  }}
                >
                  <p>
                    فایل انتخاب‌شده: <span dir="ltr">{pendingFile.name}</span>
                  </p>
                  <label>
                    عنوان
                    <input
                      type="text"
                      value={title}
                      maxLength={MAX_DOCUMENT_TITLE_LENGTH}
                      onChange={(event) => setTitle(event.target.value)}
                    />
                  </label>
                  <div className="file-upload-actions">
                    <button type="submit" className="button button-primary" disabled={uploading}>
                      {uploading ? 'در حال آپلود…' : 'ذخیره سند'}
                    </button>
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={uploading}
                      onClick={() => {
                        setPendingFile(null)
                        setTitle('')
                      }}
                    >
                      انصراف
                    </button>
                  </div>
                </form>
              )}

              {status === 'loading' && <TaskListSkeleton />}
              {status === 'error' && (
                <EmptyState title="بارگذاری اسناد انجام نشد" message="اتصال را بررسی کن و دوباره تلاش کن.">
                  <button type="button" className="button button-secondary" onClick={() => void refresh()}>
                    تلاش دوباره
                  </button>
                </EmptyState>
              )}
              {status === 'ready' && documents.length === 0 && !pendingFile && (
                <EmptyState title="هنوز سندی آپلود نکردی" message="فایل Markdown، تصویر، PDF یا هر فایل دیگری را اینجا نگه دار." />
              )}
              {status === 'ready' && documents.length > 0 && visible.length === 0 && (
                <EmptyState title="سندی پیدا نشد" message="عبارت جستجو را تغییر بده." />
              )}
              {status === 'ready' && visible.length > 0 && (
                <ul className="file-grid">
                  {visible.map((item) => (
                    <DocumentCard key={item.id} document={item} />
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  )
}

function DocumentDetail({
  id,
  onRenamed,
  onDeleted,
}: {
  id: string
  onRenamed: (document: DocumentRecord) => void
  onDeleted: (id: string) => void
}) {
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [content, setContent] = useState<DocumentContent | null>(null)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    api.files
      .content(id)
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

  const download = () => {
    const bytes = base64ToBytes(content.data)
    downloadFile(
      new Blob([bytes.buffer as ArrayBuffer], { type: content.mimeType || 'application/octet-stream' }),
      content.originalName,
    )
  }

  const copy = async () => {
    if (kind === 'markdown' || kind === 'text') {
      setMessage((await copyText(text)) ? 'متن کپی شد.' : 'کپی انجام نشد.')
      return
    }
    if (kind === 'image' && previewUrl) {
      try {
        const blob = await fetch(previewUrl).then((response) => response.blob())
        await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })])
        setMessage('تصویر کپی شد.')
      } catch {
        setMessage('کپی تصویر در این مرورگر انجام نشد.')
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
      setMessage('عنوان ذخیره شد.')
    } catch {
      setMessage('تغییر عنوان انجام نشد.')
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
      setMessage('حذف انجام نشد.')
      setBusy(false)
    }
  }

  return (
    <article className="file-detail">
      <a className="button button-secondary button-small" href={filesHref()}>
        همه اسناد
      </a>
      <h2>{content.title}</h2>
      <p className="file-list-meta" dir="ltr">
        {content.originalName}
      </p>
      <p className="file-list-meta">
        {content.mimeType || 'نوع نامشخص'} · {formatBytes(content.sizeBytes)}
      </p>

      <div className="file-detail-actions">
        <button type="button" className="button button-secondary button-small" onClick={download}>
          <DownloadIcon size={14} />
          دانلود
        </button>
        {(kind === 'markdown' || kind === 'text' || kind === 'image') && (
          <button type="button" className="button button-secondary button-small" onClick={() => void copy()}>
            <CopyIcon size={14} />
            کپی
          </button>
        )}
        <button type="button" className="button button-secondary button-small" onClick={() => void remove()} disabled={busy}>
          <TrashIcon size={14} />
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
        <button type="submit" className="button button-primary button-small" disabled={busy}>
          ذخیره عنوان
        </button>
      </form>

      {message && <p className="file-message">{message}</p>}

      {kind === 'markdown' && (
        <>
          <div className="prompt-markdown file-markdown" dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }} />
          <pre className="file-source">{text}</pre>
        </>
      )}
      {kind === 'text' && <pre className="file-source">{text}</pre>}
      {kind === 'image' && previewUrl && <img className="file-image" src={previewUrl} alt={content.title} />}
      {kind === 'pdf' && previewUrl && (
        <iframe className="file-pdf" title={content.title} src={previewUrl} />
      )}
      {kind === 'other' && <p className="project-muted">برای این نوع فایل پیش‌نمایش نیست. می‌توانی آن را دانلود کنی.</p>}
    </article>
  )
}
