import { randomUUID } from 'node:crypto'
import type { InArgs, InStatement, InValue, ResultSet } from '@libsql/client/web'
import {
  MARKETING_CHANNELS,
  MARKETING_PAGE_SIZE,
  MARKETING_PURPOSES,
  type MarketingApp,
  type MarketingChannel,
  type MarketingContact,
  type MarketingContactDraft,
  type MarketingContactFilters,
  type MarketingContactPage,
  type MarketingExportState,
  type MarketingPurpose,
  type MarketingReception,
  type MarketingStats,
  type MarketingWorkspaceState,
} from '../shared/marketing.js'
import { ensureSchema, getDb } from './db.js'
import { ApiError } from './errors.js'

interface AppRow {
  id: string
  name: string
  created_at: string
  updated_at: string
}

interface ContactRow {
  id: string
  purpose: MarketingPurpose
  phone: string
  name: string
  business_name: string
  instagram: string
  notes: string
  reception: MarketingReception | ''
  created_at: string
  updated_at: string
}

interface ContactAppRow {
  contact_id: string
  app_id: string
}

interface ContactChannelRow {
  contact_id: string
  channel: MarketingChannel
}

export type MarketingAppInput = { name: string }
export type MarketingAppPatch = Partial<MarketingAppInput>
export type MarketingContactInput = MarketingContactDraft
export type MarketingContactPatch = Partial<MarketingContactDraft>

type SqlStatement = { sql: string; args: InArgs }

const now = () => new Date().toISOString()

async function database() {
  await ensureSchema()
  return getDb()
}

async function rows<T>(sql: string, args: InArgs = []): Promise<T[]> {
  const db = await database()
  const result = await db.execute({ sql, args })
  return result.rows as unknown as T[]
}

async function firstRow<T>(sql: string, args: InArgs = []): Promise<T | undefined> {
  return (await rows<T>(sql, args))[0]
}

async function change(sql: string, args: InArgs = []): Promise<number> {
  const db = await database()
  const result = await db.execute({ sql, args })
  return result.rowsAffected
}

async function transaction(statements: InStatement[]): Promise<ResultSet[]> {
  const db = await database()
  return db.batch(statements, 'write')
}

function notFound(): ApiError {
  return new ApiError(404, 'not_found')
}

function toApp(row: AppRow): MarketingApp {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

interface Clause {
  sql: string
  args: InValue[]
}

function contactClauses(userId: string, filters: MarketingContactFilters): Clause {
  const clauses: string[] = ['c.user_id = ?']
  const args: InValue[] = [userId]

  if (filters.purpose !== null) {
    clauses.push('c.purpose = ?')
    args.push(filters.purpose)
  }
  if (filters.reception !== null) {
    clauses.push('c.reception = ?')
    args.push(filters.reception)
  }
  if (filters.appId !== null) {
    clauses.push(
      `EXISTS (SELECT 1 FROM marketing_contact_apps ca WHERE ca.contact_id = c.id AND ca.app_id = ?)`,
    )
    args.push(filters.appId)
  }
  if (filters.channel !== null) {
    clauses.push(
      `EXISTS (SELECT 1 FROM marketing_contact_channels ch WHERE ch.contact_id = c.id AND ch.channel = ?)`,
    )
    args.push(filters.channel)
  }
  if (filters.query !== '') {
    const pattern = `%${escapeLike(filters.query)}%`
    clauses.push(
      `(c.name LIKE ? ESCAPE '\\'
        OR c.phone LIKE ? ESCAPE '\\'
        OR c.business_name LIKE ? ESCAPE '\\'
        OR c.instagram LIKE ? ESCAPE '\\'
        OR c.notes LIKE ? ESCAPE '\\'
        OR EXISTS (
          SELECT 1 FROM marketing_contact_apps ca
          JOIN marketing_apps a ON a.id = ca.app_id AND a.user_id = ?
          WHERE ca.contact_id = c.id AND a.name LIKE ? ESCAPE '\\'
        ))`,
    )
    args.push(pattern, pattern, pattern, pattern, pattern, userId, pattern)
  }

  return { sql: clauses.join(' AND '), args }
}

async function loadLinks(contactIds: string[]): Promise<{
  appsByContact: Map<string, string[]>
  channelsByContact: Map<string, MarketingChannel[]>
}> {
  const appsByContact = new Map<string, string[]>()
  const channelsByContact = new Map<string, MarketingChannel[]>()
  if (contactIds.length === 0) return { appsByContact, channelsByContact }

  const placeholders = contactIds.map(() => '?').join(', ')
  const [appRows, channelRows] = await Promise.all([
    rows<ContactAppRow>(
      `SELECT contact_id, app_id FROM marketing_contact_apps
       WHERE contact_id IN (${placeholders})
       ORDER BY app_id ASC`,
      contactIds,
    ),
    rows<ContactChannelRow>(
      `SELECT contact_id, channel FROM marketing_contact_channels
       WHERE contact_id IN (${placeholders})
       ORDER BY channel ASC`,
      contactIds,
    ),
  ])

  for (const row of appRows) {
    const list = appsByContact.get(row.contact_id) ?? []
    list.push(row.app_id)
    appsByContact.set(row.contact_id, list)
  }
  for (const row of channelRows) {
    const list = channelsByContact.get(row.contact_id) ?? []
    list.push(row.channel)
    channelsByContact.set(row.contact_id, list)
  }

  return { appsByContact, channelsByContact }
}

function toContact(
  row: ContactRow,
  appIds: string[],
  channels: MarketingChannel[],
): MarketingContact {
  return {
    id: row.id,
    purpose: row.purpose,
    phone: row.phone,
    name: row.name,
    businessName: row.business_name,
    instagram: row.instagram,
    notes: row.notes,
    reception: row.reception,
    appIds,
    channels,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function hydrateContacts(contactRows: ContactRow[]): Promise<MarketingContact[]> {
  const { appsByContact, channelsByContact } = await loadLinks(contactRows.map((row) => row.id))
  return contactRows.map((row) =>
    toContact(row, appsByContact.get(row.id) ?? [], channelsByContact.get(row.id) ?? []),
  )
}

async function getContact(userId: string, id: string): Promise<MarketingContact> {
  const row = await firstRow<ContactRow>(
    'SELECT * FROM marketing_contacts WHERE id = ? AND user_id = ?',
    [id, userId],
  )
  if (!row) throw notFound()
  const [contact] = await hydrateContacts([row])
  return contact
}

async function assertAppsExist(userId: string, appIds: string[]): Promise<void> {
  if (appIds.length === 0) return
  const unique = [...new Set(appIds)]
  const placeholders = unique.map(() => '?').join(', ')
  const found = await rows<{ id: string }>(
    `SELECT id FROM marketing_apps WHERE user_id = ? AND id IN (${placeholders})`,
    [userId, ...unique],
  )
  if (found.length !== unique.length) throw new ApiError(400, 'unknown_app')
}

function linkStatements(
  contactId: string,
  appIds: string[],
  channels: MarketingChannel[],
): SqlStatement[] {
  const statements: SqlStatement[] = [
    { sql: 'DELETE FROM marketing_contact_apps WHERE contact_id = ?', args: [contactId] },
    { sql: 'DELETE FROM marketing_contact_channels WHERE contact_id = ?', args: [contactId] },
  ]
  for (const appId of [...new Set(appIds)]) {
    statements.push({
      sql: 'INSERT INTO marketing_contact_apps (contact_id, app_id) VALUES (?, ?)',
      args: [contactId, appId],
    })
  }
  for (const channel of [...new Set(channels)]) {
    statements.push({
      sql: 'INSERT INTO marketing_contact_channels (contact_id, channel) VALUES (?, ?)',
      args: [contactId, channel],
    })
  }
  return statements
}

export async function listMarketingApps(userId: string): Promise<MarketingApp[]> {
  const appRows = await rows<AppRow>(
    'SELECT * FROM marketing_apps WHERE user_id = ? ORDER BY name COLLATE NOCASE ASC, created_at ASC',
    [userId],
  )
  return appRows.map(toApp)
}

export async function createMarketingApp(
  userId: string,
  input: MarketingAppInput,
): Promise<MarketingApp> {
  const id = randomUUID()
  const stamp = now()
  await change(
    `INSERT INTO marketing_apps (id, user_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
    [id, userId, input.name, stamp, stamp],
  )
  return { id, name: input.name, createdAt: stamp, updatedAt: stamp }
}

export async function updateMarketingApp(
  userId: string,
  id: string,
  patch: MarketingAppPatch,
): Promise<MarketingApp> {
  if (patch.name === undefined) return getAppOrThrow(userId, id)
  const stamp = now()
  const affected = await change(
    'UPDATE marketing_apps SET name = ?, updated_at = ? WHERE id = ? AND user_id = ?',
    [patch.name, stamp, id, userId],
  )
  if (affected === 0) throw notFound()
  return getAppOrThrow(userId, id)
}

async function getAppOrThrow(userId: string, id: string): Promise<MarketingApp> {
  const row = await firstRow<AppRow>(
    'SELECT * FROM marketing_apps WHERE id = ? AND user_id = ?',
    [id, userId],
  )
  if (!row) throw notFound()
  return toApp(row)
}

export async function deleteMarketingApp(userId: string, id: string): Promise<void> {
  const exists = await firstRow(
    'SELECT 1 AS found FROM marketing_apps WHERE id = ? AND user_id = ?',
    [id, userId],
  )
  if (!exists) throw notFound()
  await transaction([
    { sql: 'DELETE FROM marketing_contact_apps WHERE app_id = ?', args: [id] },
    { sql: 'DELETE FROM marketing_apps WHERE id = ? AND user_id = ?', args: [id, userId] },
  ])
}

export async function getMarketingWorkspaceState(
  userId: string,
): Promise<MarketingWorkspaceState> {
  const [apps, stats] = await Promise.all([
    listMarketingApps(userId),
    getMarketingStats(userId),
  ])
  return { apps, stats }
}

export async function getMarketingStats(userId: string): Promise<MarketingStats> {
  const byPurpose = Object.fromEntries(MARKETING_PURPOSES.map((p) => [p, 0])) as Record<
    MarketingPurpose,
    number
  >
  const byReception: Record<MarketingReception | 'unset', number> = {
    low: 0,
    medium: 0,
    high: 0,
    unset: 0,
  }
  const byChannel = Object.fromEntries(MARKETING_CHANNELS.map((c) => [c, 0])) as Record<
    MarketingChannel,
    number
  >

  const [totalRow, purposeRows, receptionRows, appRows, channelRows] = await Promise.all([
    firstRow<{ total: number }>(
      'SELECT COUNT(*) AS total FROM marketing_contacts WHERE user_id = ?',
      [userId],
    ),
    rows<{ purpose: MarketingPurpose; count: number }>(
      'SELECT purpose, COUNT(*) AS count FROM marketing_contacts WHERE user_id = ? GROUP BY purpose',
      [userId],
    ),
    rows<{ reception: MarketingReception | ''; count: number }>(
      'SELECT reception, COUNT(*) AS count FROM marketing_contacts WHERE user_id = ? GROUP BY reception',
      [userId],
    ),
    rows<{ app_id: string; count: number }>(
      `SELECT ca.app_id, COUNT(*) AS count
       FROM marketing_contact_apps ca
       JOIN marketing_contacts c ON c.id = ca.contact_id AND c.user_id = ?
       GROUP BY ca.app_id`,
      [userId],
    ),
    rows<{ channel: MarketingChannel; count: number }>(
      `SELECT ch.channel, COUNT(*) AS count
       FROM marketing_contact_channels ch
       JOIN marketing_contacts c ON c.id = ch.contact_id AND c.user_id = ?
       GROUP BY ch.channel`,
      [userId],
    ),
  ])

  for (const row of purposeRows) byPurpose[row.purpose] = Number(row.count)
  for (const row of receptionRows) {
    if (row.reception === '') byReception.unset = Number(row.count)
    else byReception[row.reception] = Number(row.count)
  }
  const byApp: Record<string, number> = {}
  for (const row of appRows) byApp[row.app_id] = Number(row.count)
  for (const row of channelRows) byChannel[row.channel] = Number(row.count)

  return {
    total: Number(totalRow?.total ?? 0),
    byPurpose,
    byReception,
    byApp,
    byChannel,
  }
}

export async function listMarketingContacts(
  userId: string,
  filters: MarketingContactFilters,
  page: number,
): Promise<MarketingContactPage> {
  const where = contactClauses(userId, filters)
  const totalRow = await firstRow<{ total: number }>(
    `SELECT COUNT(*) AS total FROM marketing_contacts c WHERE ${where.sql}`,
    where.args,
  )
  const total = Number(totalRow?.total ?? 0)
  const offset = (page - 1) * MARKETING_PAGE_SIZE
  const contactRows = await rows<ContactRow>(
    `SELECT c.* FROM marketing_contacts c
     WHERE ${where.sql}
     ORDER BY c.updated_at DESC, c.created_at DESC
     LIMIT ? OFFSET ?`,
    [...where.args, MARKETING_PAGE_SIZE, offset],
  )
  return {
    items: await hydrateContacts(contactRows),
    total,
    page,
  }
}

export async function createMarketingContact(
  userId: string,
  input: MarketingContactInput,
): Promise<MarketingContact> {
  await assertAppsExist(userId, input.appIds)
  const id = randomUUID()
  const stamp = now()
  await transaction([
    {
      sql: `INSERT INTO marketing_contacts
        (id, user_id, purpose, phone, name, business_name, instagram, notes, reception, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        userId,
        input.purpose,
        input.phone,
        input.name,
        input.businessName,
        input.instagram,
        input.notes,
        input.reception,
        stamp,
        stamp,
      ],
    },
    ...linkStatements(id, input.appIds, input.channels),
  ])
  return getContact(userId, id)
}

export async function updateMarketingContact(
  userId: string,
  id: string,
  patch: MarketingContactPatch,
): Promise<MarketingContact> {
  const existing = await getContact(userId, id)
  const next: MarketingContactDraft = {
    purpose: patch.purpose ?? existing.purpose,
    phone: patch.phone ?? existing.phone,
    name: patch.name ?? existing.name,
    businessName: patch.businessName ?? existing.businessName,
    instagram: patch.instagram ?? existing.instagram,
    notes: patch.notes ?? existing.notes,
    reception: patch.reception ?? existing.reception,
    appIds: patch.appIds ?? existing.appIds,
    channels: patch.channels ?? existing.channels,
  }
  await assertAppsExist(userId, next.appIds)
  const stamp = now()
  await transaction([
    {
      sql: `UPDATE marketing_contacts SET
        purpose = ?, phone = ?, name = ?, business_name = ?, instagram = ?,
        notes = ?, reception = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`,
      args: [
        next.purpose,
        next.phone,
        next.name,
        next.businessName,
        next.instagram,
        next.notes,
        next.reception,
        stamp,
        id,
        userId,
      ],
    },
    ...linkStatements(id, next.appIds, next.channels),
  ])
  return getContact(userId, id)
}

/** Deletes a contact, throwing 404 when it does not exist. */
export async function deleteMarketingContact(userId: string, id: string): Promise<void> {
  const exists = await firstRow(
    'SELECT 1 AS found FROM marketing_contacts WHERE id = ? AND user_id = ?',
    [id, userId],
  )
  if (!exists) throw notFound()
  await transaction([
    { sql: 'DELETE FROM marketing_contact_apps WHERE contact_id = ?', args: [id] },
    { sql: 'DELETE FROM marketing_contact_channels WHERE contact_id = ?', args: [id] },
    { sql: 'DELETE FROM marketing_contacts WHERE id = ? AND user_id = ?', args: [id, userId] },
  ])
}

export async function exportMarketingData(userId: string): Promise<MarketingExportState> {
  const [apps, contactRows] = await Promise.all([
    listMarketingApps(userId),
    rows<ContactRow>(
      'SELECT * FROM marketing_contacts WHERE user_id = ? ORDER BY updated_at DESC, created_at DESC',
      [userId],
    ),
  ])
  return {
    apps,
    contacts: await hydrateContacts(contactRows),
  }
}

/** Empty filters used when none are supplied. */
export const EMPTY_MARKETING_FILTERS: MarketingContactFilters = {
  purpose: null,
  reception: null,
  appId: null,
  channel: null,
  query: '',
}
