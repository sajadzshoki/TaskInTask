/** Normalizes Iranian mobile numbers to canonical `09xxxxxxxxx` form. */

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

/**
 * Accepts common forms: 09xxxxxxxxx, 9xxxxxxxxx, +989xxxxxxxxx, 00989xxxxxxxxx.
 * Returns the canonical 11-digit `09…` string, or null when invalid.
 */
export function normalizeIranPhone(raw: string): string | null {
  let digits = digitsOnly(raw.trim())
  if (digits.startsWith('0098')) digits = digits.slice(4)
  else if (digits.startsWith('98')) digits = digits.slice(2)
  if (digits.length === 10 && digits.startsWith('9')) digits = `0${digits}`
  if (!/^09\d{9}$/.test(digits)) return null
  return digits
}
