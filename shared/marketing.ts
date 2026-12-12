// Marketing CRM domain model shared by the browser app and the API server.

export const MARKETING_PURPOSES = ['app_promo', 'lead_hunt'] as const
export type MarketingPurpose = (typeof MARKETING_PURPOSES)[number]
export const DEFAULT_MARKETING_PURPOSE: MarketingPurpose = 'app_promo'

export const MARKETING_RECEPTIONS = ['low', 'medium', 'high'] as const
export type MarketingReception = (typeof MARKETING_RECEPTIONS)[number]

export const MARKETING_CHANNELS = [
  'instagram',
  'telegram',
  'whatsapp',
  'bale',
  'eita',
  'sms',
] as const
export type MarketingChannel = (typeof MARKETING_CHANNELS)[number]

export const MAX_MARKETING_APP_NAME_LENGTH = 80
export const MAX_MARKETING_NAME_LENGTH = 120
export const MAX_MARKETING_BUSINESS_NAME_LENGTH = 160
export const MAX_MARKETING_PHONE_LENGTH = 40
export const MAX_MARKETING_INSTAGRAM_LENGTH = 120
export const MAX_MARKETING_NOTES_LENGTH = 4000

/** Contacts per page in the marketing list. */
export const MARKETING_PAGE_SIZE = 20

export interface MarketingApp {
  id: string
  name: string
  createdAt: string
  updatedAt: string
}

export interface MarketingContact {
  id: string
  purpose: MarketingPurpose
  phone: string
  name: string
  businessName: string
  instagram: string
  notes: string
  /** Empty string when not set. */
  reception: MarketingReception | ''
  appIds: string[]
  channels: MarketingChannel[]
  createdAt: string
  updatedAt: string
}

/** Fields editable through the contact form. All optional except purpose. */
export interface MarketingContactDraft {
  purpose: MarketingPurpose
  phone: string
  name: string
  businessName: string
  instagram: string
  notes: string
  reception: MarketingReception | ''
  appIds: string[]
  channels: MarketingChannel[]
}

export interface MarketingContactFilters {
  purpose: MarketingPurpose | null
  reception: MarketingReception | null
  appId: string | null
  channel: MarketingChannel | null
  query: string
}

export interface MarketingContactPage {
  items: MarketingContact[]
  total: number
  page: number
}

export interface MarketingStats {
  total: number
  byPurpose: Record<MarketingPurpose, number>
  byReception: Record<MarketingReception | 'unset', number>
  byApp: Record<string, number>
  byChannel: Record<MarketingChannel, number>
}

export interface MarketingWorkspaceState {
  apps: MarketingApp[]
  stats: MarketingStats
}

/** Full data set used for exports. */
export interface MarketingExportState {
  apps: MarketingApp[]
  contacts: MarketingContact[]
}
