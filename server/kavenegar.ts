import { ApiError } from './errors.js'

/**
 * Sends an OTP SMS through Kavenegar verify/lookup.
 * Requires KAVEHNEGAR_API_KEY and KAVEHNEGAR_OTP_TEMPLATE (panel template with %token).
 */
export async function sendOtpSms(receptor: string, token: string): Promise<void> {
  const apiKey = (process.env.KAVEHNEGAR_API_KEY ?? '').trim()
  const template = (process.env.KAVEHNEGAR_OTP_TEMPLATE ?? '').trim()
  if (apiKey === '' || template === '') {
    throw new ApiError(500, 'sms_not_configured')
  }

  const url = new URL(`https://api.kavenegar.com/v1/${apiKey}/verify/lookup.json`)
  url.searchParams.set('receptor', receptor)
  url.searchParams.set('token', token)
  url.searchParams.set('template', template)

  let response: Response
  try {
    response = await fetch(url)
  } catch {
    throw new ApiError(502, 'sms_failed')
  }

  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // Non-JSON: treat as failure below.
  }

  const returnStatus =
    typeof body === 'object' &&
    body !== null &&
    'return' in body &&
    typeof (body as { return?: { status?: unknown } }).return?.status === 'number'
      ? (body as { return: { status: number } }).return.status
      : null

  if (!response.ok || returnStatus !== 200) {
    console.error('[kavenegar] lookup failed:', returnStatus ?? response.status, body)
    throw new ApiError(502, 'sms_failed')
  }
}
