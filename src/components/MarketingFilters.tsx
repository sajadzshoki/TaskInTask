import { useEffect, useState, type ReactNode } from 'react'
import {
  MARKETING_CHANNELS,
  MARKETING_PURPOSES,
  MARKETING_RECEPTIONS,
  type MarketingApp,
  type MarketingChannel,
  type MarketingContactFilters,
  type MarketingPurpose,
  type MarketingReception,
} from '../../shared/marketing'
import {
  MARKETING_CHANNEL_LABELS,
  MARKETING_PURPOSE_LABELS,
  MARKETING_RECEPTION_LABELS,
} from '../labels'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { toPersianDigits } from '../taskUtils'
import { FilterIcon, XIcon } from './icons'

interface MarketingFiltersProps {
  filters: MarketingContactFilters
  apps: MarketingApp[]
  onChange: (patch: Partial<MarketingContactFilters>) => void
  className?: string
}

function countActiveFilters(filters: MarketingContactFilters): number {
  let count = 0
  if (filters.purpose !== null) count += 1
  if (filters.reception !== null) count += 1
  if (filters.appId !== null) count += 1
  if (filters.channel !== null) count += 1
  return count
}

export function MarketingFilters({ filters, apps, onChange, className = '' }: MarketingFiltersProps) {
  return (
    <div className={`marketing-filter-bar${className ? ` ${className}` : ''}`}>
      <label className="filter-field">
        <span className="filter-field-label">هدف</span>
        <select
          className="field-select filter-select"
          value={filters.purpose ?? ''}
          onChange={(event) =>
            onChange({
              purpose: event.target.value === '' ? null : (event.target.value as MarketingPurpose),
            })
          }
        >
          <option value="">همه</option>
          {MARKETING_PURPOSES.map((purpose) => (
            <option key={purpose} value={purpose}>
              {MARKETING_PURPOSE_LABELS[purpose]}
            </option>
          ))}
        </select>
      </label>

      <label className="filter-field">
        <span className="filter-field-label">استقبال</span>
        <select
          className="field-select filter-select"
          value={filters.reception ?? ''}
          onChange={(event) =>
            onChange({
              reception:
                event.target.value === '' ? null : (event.target.value as MarketingReception),
            })
          }
        >
          <option value="">همه</option>
          {MARKETING_RECEPTIONS.map((reception) => (
            <option key={reception} value={reception}>
              {MARKETING_RECEPTION_LABELS[reception]}
            </option>
          ))}
        </select>
      </label>

      <label className="filter-field">
        <span className="filter-field-label">اپ</span>
        <select
          className="field-select filter-select"
          value={filters.appId ?? ''}
          onChange={(event) =>
            onChange({ appId: event.target.value === '' ? null : event.target.value })
          }
        >
          <option value="">همه</option>
          {apps.map((app) => (
            <option key={app.id} value={app.id}>
              {app.name}
            </option>
          ))}
        </select>
      </label>

      <label className="filter-field">
        <span className="filter-field-label">کانال</span>
        <select
          className="field-select filter-select"
          value={filters.channel ?? ''}
          onChange={(event) =>
            onChange({
              channel: event.target.value === '' ? null : (event.target.value as MarketingChannel),
            })
          }
        >
          <option value="">همه</option>
          {MARKETING_CHANNELS.map((channel) => (
            <option key={channel} value={channel}>
              {MARKETING_CHANNEL_LABELS[channel]}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

interface MarketingFilterBarProps {
  filters: MarketingContactFilters
  apps: MarketingApp[]
  onChange: (patch: Partial<MarketingContactFilters>) => void
  trailing?: ReactNode
}

/** Inline filters on desktop; a trigger + modal on narrow screens. */
export function MarketingFilterBar({ filters, apps, onChange, trailing }: MarketingFilterBarProps) {
  const [open, setOpen] = useState(false)
  const activeCount = countActiveFilters(filters)
  useBodyScrollLock(open)

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open])

  const clearFilters = () => {
    onChange({ purpose: null, reception: null, appId: null, channel: null })
  }

  return (
    <>
      <div className="filter-bar marketing-filter-row">
        <button
          type="button"
          className="button button-secondary button-small marketing-filter-trigger"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-haspopup="dialog"
        >
          <FilterIcon size={14} />
          <span>فیلترها</span>
          {activeCount > 0 && (
            <span className="filter-count-badge" aria-label={`${toPersianDigits(activeCount)} فیلتر فعال`}>
              {toPersianDigits(activeCount)}
            </span>
          )}
        </button>

        <div className="marketing-filters-inline">
          <MarketingFilters filters={filters} apps={apps} onChange={onChange} />
        </div>

        {trailing}
      </div>

      {open && (
        <div className="modal-overlay" onClick={() => setOpen(false)}>
          <div
            className="modal marketing-filter-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="marketing-filter-heading"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <h2 id="marketing-filter-heading">فیلترها</h2>
              <button type="button" className="icon-button" onClick={() => setOpen(false)} aria-label="بستن">
                <XIcon />
              </button>
            </div>

            <div className="modal-body">
              <MarketingFilters
                filters={filters}
                apps={apps}
                onChange={onChange}
                className="marketing-filter-bar-stacked"
              />
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={clearFilters}
                disabled={activeCount === 0}
              >
                پاک کردن
              </button>
              <button type="button" className="button button-primary" onClick={() => setOpen(false)}>
                اعمال
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
