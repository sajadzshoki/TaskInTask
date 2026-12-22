import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { MAX_DOCUMENT_BYTES, MAX_DOCUMENT_TITLE_LENGTH, type DocumentRecord } from '../shared/documents'
import { api, ApiError } from './api'
import { CACHE_KEYS, peekCache } from './dataCache'
import { assertDocumentSize, documentKind, readFileAsBase64 } from './documentFiles'
import { getFileId } from './routing'
import { toPersianDigits } from './taskUtils'
import { useSession } from './components/SessionGate'
import { useTheme } from './hooks/useTheme'
import { PageHeader } from './components/PageHeader'
import { EmptyState } from './components/EmptyState'
import { SearchBar } from './components/SearchBar'
import { TaskListSkeleton } from './components/TaskListSkeleton'
import { DocumentCard } from './components/DocumentCard'
import { DocumentDetail } from './components/DocumentDetail'
import { forgetDocumentContent, rememberDocumentTitle } from './documentContentCache'
import { PlusIcon, UploadIcon } from './components/icons'

type LoadStatus = 'loading' | 'ready' | 'error'
type FileKindFilter = 'all' | ReturnType<typeof documentKind>

const KIND_FILTERS: { id: FileKindFilter; label: string }[] = [
  { id: 'all', label: 'همه' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'text', label: 'متن' },
  { id: 'image', label: 'تصویر' },
  { id: 'pdf', label: 'PDF' },
  { id: 'other', label: 'سایر' },
]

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
  const [kindFilter, setKindFilter] = useState<FileKindFilter>('all')
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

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

  const kindCounts = useMemo(() => {
    const counts: Record<FileKindFilter, number> = {
      all: documents.length,
      markdown: 0,
      text: 0,
      image: 0,
      pdf: 0,
      other: 0,
    }
    for (const item of documents) counts[documentKind(item.originalName, item.mimeType)] += 1
    return counts
  }, [documents])

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return documents.filter((item) => {
      const kind = documentKind(item.originalName, item.mimeType)
      if (kindFilter !== 'all' && kind !== kindFilter) return false
      if (!query) return true
      return `${item.title}\n${item.originalName}`.toLocaleLowerCase().includes(query)
    })
  }, [documents, kindFilter, search])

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

  const hasDraggedFiles = (event: DragEvent) =>
    Array.from(event.dataTransfer?.types ?? []).includes('Files')

  const onDragEnter = (event: DragEvent) => {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    dragDepth.current += 1
    setDragging(true)
  }

  const onDragOver = (event: DragEvent) => {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }

  const onDragLeave = (event: DragEvent) => {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }

  const onDrop = (event: DragEvent) => {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    pickFile(event.dataTransfer.files[0])
  }

  useEffect(() => {
    if (fileId) return
    const preventBrowserOpen = (event: Event) => {
      const dragEvent = event as unknown as DragEvent
      if (Array.from(dragEvent.dataTransfer?.types ?? []).includes('Files')) event.preventDefault()
    }
    window.addEventListener('dragover', preventBrowserOpen)
    window.addEventListener('drop', preventBrowserOpen)
    return () => {
      window.removeEventListener('dragover', preventBrowserOpen)
      window.removeEventListener('drop', preventBrowserOpen)
    }
  }, [fileId])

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
      const createdKind = documentKind(created.originalName, created.mimeType)
      setDocuments((current) => [created, ...current.filter((item) => item.id !== created.id)])
      setPendingFile(null)
      setTitle('')
      if (kindFilter !== 'all' && kindFilter !== createdKind) setKindFilter('all')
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
              documents={documents}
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
            <div
              className="file-page"
              onDragEnter={onDragEnter}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
            >
              <label
                className={`file-dropzone${dragging ? ' is-dragging' : ''}`}
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    fileInputRef.current?.click()
                  }
                }}
              >
                <span className="file-dropzone-icon" aria-hidden="true">
                  <UploadIcon size={20} />
                </span>
                <p className="file-dropzone-title">
                  {dragging ? 'فایل را اینجا رها کن' : 'فایل را بکش و اینجا رها کن'}
                </p>
                <p className="file-dropzone-hint">یا کلیک کن و از سیستم انتخابش کن. Markdown، تصویر، PDF و بقیه فایل‌ها.</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={(event) => {
                    pickFile(event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
              </label>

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

              {status === 'ready' && documents.length > 0 && (
                <div className="file-filter-bar" role="group" aria-label="فیلتر نوع فایل">
                  {KIND_FILTERS.map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      className={`project-filter${kindFilter === filter.id ? ' is-active' : ''}`}
                      aria-pressed={kindFilter === filter.id}
                      onClick={() => setKindFilter(filter.id)}
                    >
                      {filter.label}
                      <span>{toPersianDigits(kindCounts[filter.id])}</span>
                    </button>
                  ))}
                </div>
              )}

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
                <EmptyState title="هنوز سندی آپلود نکردی" message="فایل را بالای صفحه بکش و رها کن، یا از دکمه آپلود انتخابش کن." />
              )}
              {status === 'ready' && documents.length > 0 && visible.length === 0 && (
                <EmptyState
                  title="سندی پیدا نشد"
                  message={kindFilter === 'all' ? 'عبارت جستجو را تغییر بده.' : 'فیلتر نوع فایل یا عبارت جستجو را تغییر بده.'}
                />
              )}
              {status === 'ready' && visible.length > 0 && (
                <ul className="file-grid">
                  {visible.map((item) => (
                    <DocumentCard key={item.id} document={item} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
