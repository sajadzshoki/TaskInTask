import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { ApiError } from './errors.js'

/** Cookie that holds the authenticated user session token. */
export const SESSION_COOKIE = 'user_session'
/** A session lasts one week. After that the password is requested again. */
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60

const MIN_SECRET_LENGTH = 32
const MAX_TOKEN_LENGTH = 512

export interface SessionSecret {
  secret: string
}

export interface SessionUser {
  id: string
}

/**
 * Reads SESSION_SECRET from the environment. Missing/short secrets fail closed
 * so the app never opens without a real signing key.
 */
export function getSessionSecret(): SessionSecret {
  const secret = process.env.SESSION_SECRET ?? ''
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new ApiError(500, 'auth_not_configured')
  }
  return { secret }
}

function signingKey(secret: string): Buffer {
  return createHmac('sha256', secret).update('user-session', 'utf8').digest()
}

function sign(secret: string, payload: string): string {
  return createHmac('sha256', signingKey(secret)).update(payload, 'utf8').digest('base64url')
}

/**
 * Token format: `<payload>.<signature>`. Payload is base64url JSON with
 * `uid` (user id) and `exp` (unix seconds).
 */
export function createSessionToken(
  config: SessionSecret,
  userId: string,
  nowMs = Date.now(),
): string {
  const claims = {
    uid: userId,
    sid: randomBytes(16).toString('base64url'),
    exp: Math.floor(nowMs / 1000) + SESSION_MAX_AGE_SECONDS,
  }
  const payload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url')
  return `${payload}.${sign(config.secret, payload)}`
}

export function readSessionUser(
  config: SessionSecret,
  token: string | undefined,
  nowMs = Date.now(),
): SessionUser | null {
  if (!token || token.length > MAX_TOKEN_LENGTH) return null
  const dot = token.indexOf('.')
  if (dot <= 0) return null

  const payload = token.slice(0, dot)
  const actual = Buffer.from(token.slice(dot + 1), 'utf8')
  const expected = Buffer.from(sign(config.secret, payload), 'utf8')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null

  let claims: unknown
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
  } catch {
    return null
  }
  if (typeof claims !== 'object' || claims === null) return null
  const record = claims as { uid?: unknown; exp?: unknown }
  if (typeof record.uid !== 'string' || record.uid.length === 0 || record.uid.length > 64) {
    return null
  }
  if (typeof record.exp !== 'number' || record.exp <= Math.floor(nowMs / 1000)) return null
  return { id: record.uid }
}

export function isValidSessionToken(
  config: SessionSecret,
  token: string | undefined,
  nowMs = Date.now(),
): boolean {
  return readSessionUser(config, token, nowMs) !== null
}

export function readNamedCookie(header: string | null, cookieName: string): string | undefined {
  if (!header) return undefined
  const prefix = `${cookieName}=`
  for (const part of header.split(';')) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) return trimmed.slice(prefix.length)
  }
  return undefined
}

export function readSessionCookie(header: string | null): string | undefined {
  return readNamedCookie(header, SESSION_COOKIE)
}

export function requestIsHttps(request: Request): boolean {
  const url = new URL(request.url)
  if (url.protocol === 'https:') return true
  const forwarded = request.headers.get('x-forwarded-proto')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim().toLowerCase()
    return first === 'https'
  }
  return false
}

export function sessionCookie(value: string, maxAgeSeconds: number, secure: boolean): string {
  const secureFlag = secure ? '; Secure' : ''
  return `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly${secureFlag}; SameSite=Strict`
}
