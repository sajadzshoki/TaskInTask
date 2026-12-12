import { useEffect, useState, type FormEvent } from 'react'
import {
  DEFAULT_MARKETING_PURPOSE,
  MARKETING_CHANNELS,
  MARKETING_PURPOSES,
  MARKETING_RECEPTIONS,
  MAX_MARKETING_BUSINESS_NAME_LENGTH,
  MAX_MARKETING_INSTAGRAM_LENGTH,
  MAX_MARKETING_NAME_LENGTH,
  MAX_MARKETING_NOTES_LENGTH,
  MAX_MARKETING_PHONE_LENGTH,
  type MarketingApp,
  type MarketingChannel,
  type MarketingContact,
  type MarketingContactDraft,
  type MarketingPurpose,
  type MarketingReception,
} from '../../shared/marketing'
import {
  MARKETING_CHANNEL_LABELS,
  MARKETING_PURPOSE_LABELS,
  MARKETING_RECEPTION_LABELS,
} from '../labels'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { MarketingChannelIcon } from './MarketingChannelIcon'
import { XIcon } from './icons'

interface MarketingContactFormModalProps {
  contact: MarketingContact | null
  apps: MarketingApp[]
  defaultAppId: string | null
  onClose: () => void
  onSubmit: (draft: MarketingContactDraft) => Promise<boolean>
}

function emptyDraft(defaultAppId: string | null): MarketingContactDraft {
  return {
    purpose: DEFAULT_MARKETING_PURPOSE,
    phone: '',
    name: '',
    businessName: '',
    instagram: '',
    notes: '',
    reception: '',
    appIds: defaultAppId ? [defaultAppId] : [],
    channels: [],
  }
}

function fromContact(contact: MarketingContact): MarketingContactDraft {
  return {
    purpose: contact.purpose,
    phone: contact.phone,
    name: contact.name,
    businessName: contact.businessName,
    instagram: contact.instagram,
    notes: contact.notes,
    reception: contact.reception,
    appIds: [...contact.appIds],
    channels: [...contact.channels],
  }
}

export function MarketingContactFormModal({
  contact,
  apps,
  defaultAppId,
  onClose,
  onSubmit,
}: MarketingContactFormModalProps) {
  const [draft, setDraft] = useState<MarketingContactDraft>(() =>
    contact ? fromContact(contact) : emptyDraft(defaultAppId),
  )
  const [submitting, setSubmitting] = useState(false)
  useBodyScrollLock()

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const toggleApp = (appId: string) => {
    setDraft((current) => ({
      ...current,
      appIds: current.appIds.includes(appId)
        ? current.appIds.filter((id) => id !== appId)
        : [...current.appIds, appId],
    }))
  }

  const toggleChannel = (channel: MarketingChannel) => {
    setDraft((current) => ({
      ...current,
      channels: current.channels.includes(channel)
        ? current.channels.filter((item) => item !== channel)
        : [...current.channels, channel],
    }))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    const ok = await onSubmit({
      ...draft,
      phone: draft.phone.trim(),
      name: draft.name.trim(),
      businessName: draft.businessName.trim(),
      instagram: draft.instagram.trim(),
      notes: draft.notes.trim(),
    })
    setSubmitting(false)
    if (!ok) return
  }

  const title = contact ? 'ویرایش مخاطب' : 'مخاطب جدید'

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal modal-wide marketing-contact-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="marketing-contact-heading"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="marketing-contact-heading">{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="بستن">
            <XIcon />
          </button>
        </div>

        <form className="modal-form marketing-contact-form" onSubmit={(event) => void handleSubmit(event)}>
          <div className="modal-body">
          <div className="field">
            <label className="field-label" htmlFor="marketing-purpose">
              هدف
            </label>
            <select
              id="marketing-purpose"
              className="field-select"
              value={draft.purpose}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  purpose: event.target.value as MarketingPurpose,
                }))
              }
              required
            >
              {MARKETING_PURPOSES.map((purpose) => (
                <option key={purpose} value={purpose}>
                  {MARKETING_PURPOSE_LABELS[purpose]}
                </option>
              ))}
            </select>
          </div>

          <div className="marketing-form-grid">
            <div className="field">
              <label className="field-label" htmlFor="marketing-name">
                نام <span className="field-optional">اختیاری</span>
              </label>
              <input
                id="marketing-name"
                type="text"
                value={draft.name}
                maxLength={MAX_MARKETING_NAME_LENGTH}
                onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
                autoFocus={!contact}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="marketing-phone">
                شماره <span className="field-optional">اختیاری</span>
              </label>
              <input
                id="marketing-phone"
                type="tel"
                dir="ltr"
                value={draft.phone}
                maxLength={MAX_MARKETING_PHONE_LENGTH}
                onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="marketing-business">
                نام کسب‌وکار <span className="field-optional">اختیاری</span>
              </label>
              <input
                id="marketing-business"
                type="text"
                value={draft.businessName}
                maxLength={MAX_MARKETING_BUSINESS_NAME_LENGTH}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, businessName: event.target.value }))
                }
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="marketing-instagram">
                اینستاگرام <span className="field-optional">اختیاری</span>
              </label>
              <input
                id="marketing-instagram"
                type="text"
                dir="ltr"
                value={draft.instagram}
                maxLength={MAX_MARKETING_INSTAGRAM_LENGTH}
                placeholder="@username"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, instagram: event.target.value }))
                }
              />
            </div>
          </div>

          <div className="field">
            <span className="field-label">
              اپ مربوطه <span className="field-optional">اختیاری، چندتایی</span>
            </span>
            {apps.length === 0 ? (
              <p className="field-hint">اول از «مدیریت اپ‌ها» حداقل یک اپ بساز.</p>
            ) : (
              <div className="choice-chip-row">
                {apps.map((app) => {
                  const active = draft.appIds.includes(app.id)
                  return (
                    <button
                      key={app.id}
                      type="button"
                      className={`choice-chip${active ? ' is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => toggleApp(app.id)}
                    >
                      {app.name}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="field">
            <span className="field-label">
              دسترسی اجتماعی <span className="field-optional">اختیاری، چندتایی</span>
            </span>
            <div className="choice-chip-row">
              {MARKETING_CHANNELS.map((channel) => {
                const active = draft.channels.includes(channel)
                return (
                  <button
                    key={channel}
                    type="button"
                    className={`choice-chip choice-chip-channel${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => toggleChannel(channel)}
                  >
                    <MarketingChannelIcon channel={channel} size={14} />
                    <span>{MARKETING_CHANNEL_LABELS[channel]}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="marketing-reception">
              استقبال <span className="field-optional">اختیاری</span>
            </label>
            <select
              id="marketing-reception"
              className="field-select"
              value={draft.reception}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  reception: event.target.value as MarketingReception | '',
                }))
              }
            >
              <option value="">—</option>
              {MARKETING_RECEPTIONS.map((reception) => (
                <option key={reception} value={reception}>
                  {MARKETING_RECEPTION_LABELS[reception]}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="marketing-notes">
              توضیحات <span className="field-optional">اختیاری</span>
            </label>
            <textarea
              id="marketing-notes"
              value={draft.notes}
              maxLength={MAX_MARKETING_NOTES_LENGTH}
              rows={4}
              onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
            />
          </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} disabled={submitting}>
              انصراف
            </button>
            <button type="submit" className="button button-primary" disabled={submitting}>
              {submitting ? 'در حال ذخیره…' : contact ? 'ذخیره تغییرات' : 'ثبت مخاطب'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
