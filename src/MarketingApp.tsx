import { useEffect, useMemo, useState } from 'react'
import { api } from './api'
import {
  MARKETING_PAGE_SIZE,
  type MarketingContact,
  type MarketingContactDraft,
} from '../shared/marketing'
import {
  LOAD_ERROR_MESSAGE,
  useMarketingWorkspace,
} from './hooks/useMarketingWorkspace'
import { useMarketingSession } from './components/MarketingSessionGate'
import { useTheme } from './hooks/useTheme'
import {
  buildMarketingExcelFile,
  buildMarketingJsonFile,
  downloadFile,
  marketingExportFileName,
} from './marketingExport'
import type { ExportFormat } from './components/ExportMenu'
import { MarketingHeader } from './components/MarketingHeader'
import { MarketingStatsBar } from './components/MarketingStatsBar'
import { SearchBar } from './components/SearchBar'
import { MarketingFilterBar } from './components/MarketingFilters'
import { MarketingExportMenu } from './components/MarketingExportMenu'
import { MarketingContactTable } from './components/MarketingContactTable'
import { MarketingContactFormModal } from './components/MarketingContactFormModal'
import { MarketingAppManagerModal } from './components/MarketingAppManagerModal'
import { Pagination } from './components/Pagination'
import { EmptyState } from './components/EmptyState'
import { TaskListSkeleton } from './components/TaskListSkeleton'
import { PlusIcon, XIcon } from './components/icons'

const SEARCH_DELAY_MS = 300
const EXPORT_ERROR_MESSAGE = 'خروجی ساخته نشد. اتصال را بررسی کن و دوباره تلاش کن.'

export function MarketingApp() {
  const { theme, toggleTheme } = useTheme()
  const { logout } = useMarketingSession()
  const workspace = useMarketingWorkspace()
  const {
    status,
    listStatus,
    apps,
    stats,
    allContacts,
    filters,
    setFilters,
    page,
    setPage,
    actionError,
    dismissActionError,
  } = workspace

  const [searchText, setSearchText] = useState('')
  const [contactModal, setContactModal] = useState<{ contact: MarketingContact | null } | null>(null)
  const [appManagerOpen, setAppManagerOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  useEffect(() => {
    const query = searchText.trim()
    if (query === filters.query) return
    const timer = window.setTimeout(() => setFilters({ query }), SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [searchText, filters.query, setFilters])

  const appsById = useMemo(() => new Map(apps.map((app) => [app.id, app])), [apps])
  const total = allContacts.length
  const pageCount = Math.max(1, Math.ceil(total / MARKETING_PAGE_SIZE))
  const safePage = Math.min(page, pageCount)

  const visibleContacts = useMemo(() => {
    const start = (safePage - 1) * MARKETING_PAGE_SIZE
    return allContacts.slice(start, start + MARKETING_PAGE_SIZE)
  }, [allContacts, safePage])

  useEffect(() => {
    if (page !== safePage) setPage(safePage)
  }, [page, safePage, setPage])

  const handleContactSubmit = async (draft: MarketingContactDraft): Promise<boolean> => {
    const ok = contactModal?.contact
      ? await workspace.updateContact(contactModal.contact.id, draft)
      : await workspace.createContact(draft)
    if (ok) setContactModal(null)
    return ok
  }

  const handleExport = async (format: ExportFormat) => {
    setExporting(true)
    setExportError(null)
    try {
      const data = await api.marketing.exportData()
      const blob = format === 'json' ? buildMarketingJsonFile(data) : buildMarketingExcelFile(data)
      downloadFile(blob, marketingExportFileName(format))
    } catch {
      setExportError(EXPORT_ERROR_MESSAGE)
    } finally {
      setExporting(false)
    }
  }

  const hasActiveFilters =
    filters.purpose !== null ||
    filters.reception !== null ||
    filters.appId !== null ||
    filters.channel !== null ||
    filters.query !== ''

  const renderContent = () => {
    if (status === 'error') {
      return (
        <EmptyState
          title="بارگذاری مارکتینگ انجام نشد"
          message={`${LOAD_ERROR_MESSAGE} سرور را بررسی کن و دوباره تلاش کن.`}
        >
          <button type="button" className="button button-secondary" onClick={() => void workspace.reload()}>
            تلاش دوباره
          </button>
        </EmptyState>
      )
    }
    if (status === 'loading' || listStatus === 'loading') {
      return <TaskListSkeleton />
    }
    if (listStatus === 'error') {
      return (
        <EmptyState title="لیست بارگذاری نشد" message={`${LOAD_ERROR_MESSAGE} دوباره تلاش کن.`}>
          <button type="button" className="button button-secondary" onClick={() => void workspace.reload()}>
            تلاش دوباره
          </button>
        </EmptyState>
      )
    }
    if (!stats || stats.total === 0) {
      return (
        <EmptyState
          title="هنوز مخاطبی ثبت نکردی"
          message="برای شروع سریع، دکمهٔ «مخاطب جدید» را بزن."
        />
      )
    }
    if (allContacts.length === 0) {
      if (filters.query !== '') {
        return (
          <EmptyState
            title="مخاطبی یافت نشد"
            message={`عبارت «${filters.query}» نتیجه‌ای نداشت.`}
          />
        )
      }
      if (hasActiveFilters) {
        return (
          <EmptyState
            title="مخاطبی با این فیلترها نیست"
            message="فیلترها را تغییر بده یا پاک کن."
          />
        )
      }
      return <EmptyState title="مخاطبی نیست" message="یک مخاطب جدید ثبت کن." />
    }

    return (
      <>
        <MarketingContactTable
          contacts={visibleContacts}
          appsById={appsById}
          onEdit={(contact) => setContactModal({ contact })}
          onDelete={(contact) => void workspace.deleteContact(contact.id)}
        />
        <Pagination page={safePage} pageCount={pageCount} total={total} onChange={setPage} />
      </>
    )
  }

  return (
    <div className="app marketing-app">
      <MarketingHeader
        theme={theme}
        onToggleTheme={toggleTheme}
        onRefresh={() => void workspace.refresh()}
        refreshing={workspace.refreshing}
        onLogout={() => void logout()}
      />

      <main className="app-main marketing-main">
        <div className="app-content">
          {status === 'ready' && stats && <MarketingStatsBar stats={stats} apps={apps} />}

          {status === 'ready' && (
            <>
              <div className="toolbar">
                <SearchBar
                  value={searchText}
                  onChange={setSearchText}
                  placeholder="جستجو در نام، شماره، کسب‌وکار، اپ…"
                  label="جستجوی مخاطبین مارکتینگ"
                />
                <div className="toolbar-actions">
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() => setAppManagerOpen(true)}
                  >
                    مدیریت اپ‌ها
                  </button>
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={() => setContactModal({ contact: null })}
                  >
                    <PlusIcon size={16} />
                    <span>مخاطب جدید</span>
                  </button>
                </div>
              </div>

              <MarketingFilterBar
                filters={filters}
                apps={apps}
                onChange={setFilters}
                trailing={
                  <MarketingExportMenu busy={exporting} onExport={(format) => void handleExport(format)} />
                }
              />
            </>
          )}

          {actionError && (
            <div className="error-banner" role="alert">
              <span>{actionError}</span>
              <button
                type="button"
                className="icon-button icon-button-small"
                onClick={dismissActionError}
                aria-label="بستن پیام"
              >
                <XIcon size={14} />
              </button>
            </div>
          )}

          {exportError && (
            <div className="error-banner" role="alert">
              <span>{exportError}</span>
              <button
                type="button"
                className="icon-button icon-button-small"
                onClick={() => setExportError(null)}
                aria-label="بستن پیام"
              >
                <XIcon size={14} />
              </button>
            </div>
          )}

          {renderContent()}
        </div>
      </main>

      <button
        type="button"
        className="marketing-fab"
        onClick={() => setContactModal({ contact: null })}
        aria-label="مخاطب جدید"
      >
        <PlusIcon size={22} />
      </button>

      {contactModal && (
        <MarketingContactFormModal
          contact={contactModal.contact}
          apps={apps}
          defaultAppId={filters.appId}
          onClose={() => setContactModal(null)}
          onSubmit={handleContactSubmit}
        />
      )}

      {appManagerOpen && (
        <MarketingAppManagerModal
          apps={apps}
          counts={stats?.byApp ?? {}}
          onClose={() => setAppManagerOpen(false)}
          onCreate={workspace.createApp}
          onUpdate={workspace.updateApp}
          onDelete={workspace.deleteApp}
        />
      )}
    </div>
  )
}
