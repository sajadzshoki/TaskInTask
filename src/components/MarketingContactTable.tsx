import {
  MARKETING_PURPOSE_LABELS,
  MARKETING_RECEPTION_LABELS,
} from '../labels'
import type { MarketingApp, MarketingContact } from '../../shared/marketing'
import { MarketingChannelIcons } from './MarketingChannelIcon'
import { EditIcon, TrashIcon } from './icons'

interface MarketingContactTableProps {
  contacts: MarketingContact[]
  appsById: Map<string, MarketingApp>
  onEdit: (contact: MarketingContact) => void
  onDelete: (contact: MarketingContact) => void
}

function cell(value: string): string {
  const trimmed = value.trim()
  return trimmed === '' ? '—' : trimmed
}

function receptionClass(reception: MarketingContact['reception']): string {
  if (reception === 'high') return 'reception-high'
  if (reception === 'medium') return 'reception-medium'
  if (reception === 'low') return 'reception-low'
  return ''
}

export function MarketingContactTable({
  contacts,
  appsById,
  onEdit,
  onDelete,
}: MarketingContactTableProps) {
  return (
    <div className="marketing-table-wrap">
      <table className="marketing-table">
        <thead>
          <tr>
            <th scope="col">هدف</th>
            <th scope="col">نام</th>
            <th scope="col">شماره</th>
            <th scope="col">کسب‌وکار</th>
            <th scope="col">اینستاگرام</th>
            <th scope="col">اپ‌ها</th>
            <th scope="col">دسترسی</th>
            <th scope="col">استقبال</th>
            <th scope="col">توضیحات</th>
            <th scope="col" className="marketing-table-actions-col">
              <span className="visually-hidden">عملیات</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {contacts.map((contact) => {
            const appNames = contact.appIds
              .map((id) => appsById.get(id)?.name)
              .filter((name): name is string => Boolean(name))

            return (
              <tr key={contact.id}>
                <td>
                  <span className={`purpose-pill purpose-${contact.purpose}`}>
                    {MARKETING_PURPOSE_LABELS[contact.purpose]}
                  </span>
                </td>
                <td className="marketing-table-strong">{cell(contact.name)}</td>
                <td dir="ltr" className="marketing-table-ltr">
                  {contact.phone.trim() ? (
                    <a className="table-link" href={`tel:${contact.phone.trim()}`}>
                      {contact.phone.trim()}
                    </a>
                  ) : (
                    '—'
                  )}
                </td>
                <td>{cell(contact.businessName)}</td>
                <td dir="ltr" className="marketing-table-ltr">
                  {contact.instagram.trim() ? (
                    <span className="instagram-cell">
                      <MarketingChannelIcons channels={['instagram']} size={14} />
                      <span>{contact.instagram.trim()}</span>
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  {appNames.length > 0 ? (
                    <span className="table-chip-row">
                      {appNames.map((name) => (
                        <span key={name} className="table-chip">
                          {name}
                        </span>
                      ))}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  <MarketingChannelIcons channels={contact.channels} size={16} />
                </td>
                <td>
                  {contact.reception ? (
                    <span className={`reception-pill ${receptionClass(contact.reception)}`}>
                      {MARKETING_RECEPTION_LABELS[contact.reception]}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="marketing-table-notes" title={contact.notes.trim() || undefined}>
                  {cell(contact.notes)}
                </td>
                <td className="marketing-table-actions-col">
                  <div className="marketing-table-actions">
                    <button
                      type="button"
                      className="icon-button icon-button-small"
                      onClick={() => onEdit(contact)}
                      aria-label="ویرایش مخاطب"
                      title="ویرایش"
                    >
                      <EditIcon size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-button icon-button-small icon-button-danger"
                      onClick={() => {
                        if (window.confirm('این مخاطب حذف شود؟')) onDelete(contact)
                      }}
                      aria-label="حذف مخاطب"
                      title="حذف"
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
