import { MAX_DOCUMENT_BYTES } from '../shared/documents'

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'))
    reader.readAsDataURL(file)
  })
}

export function assertDocumentSize(file: File): void {
  if (file.size <= 0 || file.size > MAX_DOCUMENT_BYTES) {
    throw new Error('file_too_large')
  }
}

export function base64ToBytes(data: string): Uint8Array {
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function base64ToText(data: string): string {
  return new TextDecoder().decode(base64ToBytes(data))
}

export function documentKind(name: string, mimeType: string): 'markdown' | 'text' | 'image' | 'pdf' | 'other' {
  const lower = name.toLowerCase()
  if (mimeType === 'text/markdown' || lower.endsWith('.md') || lower.endsWith('.markdown')) return 'markdown'
  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf'
  if (mimeType.startsWith('image/')) return 'image'
  if (mimeType.startsWith('text/') || lower.endsWith('.txt')) return 'text'
  return 'other'
}

export function formatBytes(size: number): string {
  if (size < 1024) return `${size} بایت`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} کیلوبایت`
  return `${(size / (1024 * 1024)).toFixed(1)} مگابایت`
}
