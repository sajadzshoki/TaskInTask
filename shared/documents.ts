// Uploaded documents. File bytes are stored separately from the list metadata.

export const MAX_DOCUMENT_TITLE_LENGTH = 200
export const MAX_DOCUMENT_NAME_LENGTH = 255
export const MAX_DOCUMENT_MIME_LENGTH = 120
/** Raw file size. Base64 plus JSON stays under the 5 MB request limit. */
export const MAX_DOCUMENT_BYTES = 3 * 1024 * 1024

export interface DocumentRecord {
  id: string
  title: string
  originalName: string
  mimeType: string
  sizeBytes: number
  createdAt: string
  updatedAt: string
}

export interface DocumentContent extends DocumentRecord {
  /** File bytes, base64 without a data-URL prefix. */
  data: string
}

export interface DocumentDraft {
  title: string
  originalName: string
  mimeType: string
  data: string
}
