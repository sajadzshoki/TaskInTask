import { randomUUID } from 'node:crypto'
import type { DocumentContent, DocumentDraft, DocumentRecord } from '../shared/documents.js'
import { ensureSchema, getDb } from './db.js'
import { ApiError } from './errors.js'

interface DocumentRow {
  id: string
  title: string
  original_name: string
  mime_type: string
  size_bytes: number
  created_at: string
  updated_at: string
}

const now = () => new Date().toISOString()

async function database() {
  await ensureSchema()
  return getDb()
}

function notFound(): ApiError {
  return new ApiError(404, 'not_found')
}

function toDocument(row: DocumentRow): DocumentRecord {
  return {
    id: row.id,
    title: row.title,
    originalName: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function listDocuments(userId: string): Promise<DocumentRecord[]> {
  const db = await database()
  const result = await db.execute({
    sql: `SELECT id, title, original_name, mime_type, size_bytes, created_at, updated_at
          FROM documents
          WHERE user_id = ?
          ORDER BY updated_at DESC, rowid DESC`,
    args: [userId],
  })
  return (result.rows as unknown as DocumentRow[]).map(toDocument)
}

async function fetchDocument(userId: string, id: string): Promise<DocumentRecord | undefined> {
  const db = await database()
  const result = await db.execute({
    sql: `SELECT id, title, original_name, mime_type, size_bytes, created_at, updated_at
          FROM documents
          WHERE id = ? AND user_id = ?`,
    args: [id, userId],
  })
  const row = result.rows[0] as unknown as DocumentRow | undefined
  return row ? toDocument(row) : undefined
}

export async function getDocument(userId: string, id: string): Promise<DocumentRecord> {
  const document = await fetchDocument(userId, id)
  if (!document) throw notFound()
  return document
}

export async function getDocumentContent(userId: string, id: string): Promise<DocumentContent> {
  const document = await getDocument(userId, id)
  const db = await database()
  const result = await db.execute({
    sql: 'SELECT data FROM document_files WHERE document_id = ?',
    args: [id],
  })
  const data = result.rows[0]?.data
  if (typeof data !== 'string') throw notFound()
  return { ...document, data }
}

export async function createDocument(userId: string, input: DocumentDraft, sizeBytes: number): Promise<DocumentRecord> {
  const id = randomUUID()
  const timestamp = now()
  const db = await database()
  await db.batch(
    [
      {
        sql: `INSERT INTO documents (
                id, user_id, title, original_name, mime_type, size_bytes, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [id, userId, input.title, input.originalName, input.mimeType, sizeBytes, timestamp, timestamp],
      },
      {
        sql: 'INSERT INTO document_files (document_id, data) VALUES (?, ?)',
        args: [id, input.data],
      },
    ],
    'write',
  )
  return getDocument(userId, id)
}

export async function renameDocument(userId: string, id: string, title: string): Promise<DocumentRecord> {
  await getDocument(userId, id)
  const db = await database()
  await db.execute({
    sql: 'UPDATE documents SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?',
    args: [title, now(), id, userId],
  })
  return getDocument(userId, id)
}

export async function deleteDocument(userId: string, id: string): Promise<void> {
  await getDocument(userId, id)
  const db = await database()
  await db.batch(
    [
      { sql: 'DELETE FROM document_files WHERE document_id = ?', args: [id] },
      { sql: 'DELETE FROM documents WHERE id = ? AND user_id = ?', args: [id, userId] },
    ],
    'write',
  )
}

/** Every document for the user, including file bytes, for the full backup. */
export async function exportDocuments(userId: string): Promise<DocumentContent[]> {
  const documents = await listDocuments(userId)
  const contents: DocumentContent[] = []
  for (const document of documents) {
    contents.push(await getDocumentContent(userId, document.id))
  }
  return contents
}
