import type { DocumentContent } from '../shared/documents'
import { api } from './api'

const contents = new Map<string, DocumentContent>()
const inflight = new Map<string, Promise<DocumentContent>>()

export function peekDocumentContent(id: string): DocumentContent | undefined {
  return contents.get(id)
}

/** Loads file bytes once and reuses them for thumbnails, hover preview, download, and copy. */
export function loadDocumentContent(id: string): Promise<DocumentContent> {
  const cached = contents.get(id)
  if (cached) return Promise.resolve(cached)
  const pending = inflight.get(id)
  if (pending) return pending

  const request = api.files
    .content(id)
    .then((content) => {
      contents.set(id, content)
      return content
    })
    .finally(() => {
      if (inflight.get(id) === request) inflight.delete(id)
    })
  inflight.set(id, request)
  return request
}

export function rememberDocumentTitle(id: string, title: string): void {
  const cached = contents.get(id)
  if (cached) contents.set(id, { ...cached, title })
}

export function forgetDocumentContent(id: string): void {
  contents.delete(id)
  inflight.delete(id)
}
