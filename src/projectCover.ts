import { MAX_PROJECT_COVER_LENGTH } from '../shared/projects'

const MAX_SOURCE_BYTES = 15 * 1024 * 1024
const MAX_EDGE = 1280
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

export class CoverError extends Error {}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new CoverError('خواندن تصویر انجام نشد. فایل دیگری انتخاب کن.'))
    image.src = url
  })
}

function encode(canvas: HTMLCanvasElement, quality: number): string {
  const webp = canvas.toDataURL('image/webp', quality)
  if (webp.startsWith('data:image/webp')) return webp
  return canvas.toDataURL('image/jpeg', quality)
}

/** Reads an uploaded image and returns a resized, compressed data URL suitable for storage. */
export async function prepareCover(file: File): Promise<string> {
  if (!ACCEPTED.includes(file.type)) {
    throw new CoverError('فقط تصویر PNG، JPEG، WebP یا GIF قابل آپلود است.')
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new CoverError('حجم تصویر زیاد است. تصویری کوچک‌تر از ۱۵ مگابایت انتخاب کن.')
  }

  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    let scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight))
    let quality = 0.84

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new CoverError('پردازش تصویر انجام نشد.')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const data = encode(canvas, quality)
      if (data.length <= MAX_PROJECT_COVER_LENGTH) return data
      scale *= 0.8
      quality = Math.max(0.5, quality - 0.08)
    }
    throw new CoverError('تصویر بعد از فشرده‌سازی هنوز بزرگ است. تصویر دیگری انتخاب کن.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
