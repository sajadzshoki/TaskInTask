import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { ApiError } from './errors.js'

/** Cookie that holds the task-manager session token. */
export const SESSION_COOKIE = 'task_session'
/** Cookie that holds the marketing CRM session token. */
export const MARKETING_SESSION_COOKIE = 'marketing_session'
/** A session lasts one week. After that the password is requested again. */
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60

const MIN_SECRET_LENGTH = 32
const MAX_TOKEN_LENGTH = 512

export type AuthRealm = 'task' | 'marketing'

export interface AuthConfig {
  password: string
  secret: string
}

/**
 * Reads APP_PASSWORD and SESSION_SECRET from the environment. If either one is
 * missing (or the secret is too short), every protected request fails with 500.
 * Nothing falls back to a default, so a forgotten variable never opens the app.
 */
export function getAuthConfig(): AuthConfig {
  const password = process.env.APP_PASSWORD ?? ''
  const secret = process.env.SESSION_SECRET ?? ''
  if (password === '' || secret.length < MIN_SECRET_LENGTH) {
    throw new ApiError(500, 'auth_not_configured')
  }
  return { password, secret }
}

/**
 * Reads MARKETING_PASSWORD and SESSION_SECRET. Independent from the task password
 * so the marketing area can be opened without unlocking the task manager.
 */
export function getMarketingAuthConfig(): AuthConfig {
  const password = process.env.MARKETING_PASSWORD ?? ''
  const secret = process.env.SESSION_SECRET ?? ''
  if (password === '' || secret.length < MIN_SECRET_LENGTH) {
    throw new ApiError(500, 'auth_not_configured')
  }
  return { password, secret }
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest()
}

/** Compares in constant time. Both sides are hashed first, so their lengths always match. */
export function passwordMatches(config: AuthConfig, candidate: string): boolean {
  return timingSafeEqual(sha256(candidate), sha256(config.password))
}

/**
 * The signing key depends on the realm, the secret and the current password.
 * Changing any of those values makes every existing session for that realm invalid.
 * Task tokens keep the historical `session:` prefix so existing cookies stay valid.
 */
function signingKey(config: AuthConfig, realm: AuthRealm): Buffer {
  const prefix = realm === 'task' ? 'session' : 'marketing'
  return createHmac('sha256', config.secret).update(`${prefix}:${config.password}`, 'utf8').digest()
}

function sign(config: AuthConfig, realm: AuthRealm, payload: string): string {
  return createHmac('sha256', signingKey(config, realm)).update(payload, 'utf8').digest('base64url')
}

/**
 * Token format: `<payload>.<signature>`. The payload is base64url JSON with a
 * random session id and an expiry (unix seconds). The signature is HMAC-SHA256.
 * Tokens are not stored anywhere; the server accepts only tokens it signed.
 */
export function createSessionToken(
  config: AuthConfig,
  realm: AuthRealm = 'task',
  nowMs = Date.now(),
): string {
  const claims = {
    sid: randomBytes(32).toString('base64url'),
    exp: Math.floor(nowMs / 1000) + SESSION_MAX_AGE_SECONDS,
  }
  const payload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url')
  return `${payload}.${sign(config, realm, payload)}`
}

export function isValidSessionToken(
  config: AuthConfig,
  token: string | undefined,
  realm: AuthRealm = 'task',
  nowMs = Date.now(),
): boolean {
  if (!token || token.length > MAX_TOKEN_LENGTH) return false
  const dot = token.indexOf('.')
  if (dot <= 0) return false

  const payload = token.slice(0, dot)
  const actual = Buffer.from(token.slice(dot + 1), 'utf8')
  const expected = Buffer.from(sign(config, realm, payload), 'utf8')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false

  let claims: unknown
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
  } catch {
    return false
  }
  const exp = typeof claims === 'object' && claims !== null ? (claims as { exp?: unknown }).exp : undefined
  return typeof exp === 'number' && exp > Math.floor(nowMs / 1000)
}

/** Returns the named cookie value from a Cookie request header, if present. */
export function readNamedCookie(header: string | null, cookieName: string): string | undefined {
  if (!header) return undefined
  const prefix = `${cookieName}=`
  for (const part of header.split(';')) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) return trimmed.slice(prefix.length)
  }
  return undefined
}

/** Returns the task session token from a Cookie request header, if present. */
export function readSessionCookie(header: string | null): string | undefined {
  return readNamedCookie(header, SESSION_COOKIE)
}

/** Returns the marketing session token from a Cookie request header, if present. */
export function readMarketingSessionCookie(header: string | null): string | undefined {
  return readNamedCookie(header, MARKETING_SESSION_COOKIE)
}

/**
 * True when the browser connection is HTTPS (directly or behind a proxy like Vercel).
 * Secure cookies must not be set on plain HTTP — browsers reject them on LAN IPs
 * such as http://192.168.x.x, which makes login appear to succeed then every
 * later request returns unauthorized.
 */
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

/**
 * HttpOnly: scripts cannot read the token.
 * Secure: only when the request is HTTPS (always on Vercel; off for local HTTP).
 * SameSite=Strict: the browser does not send it on cross-site requests, which
 * blocks cross-site request forgery.
 */
export function namedSessionCookie(
  cookieName: string,
  value: string,
  maxAgeSeconds: number,
  secure: boolean,
): string {
  const secureFlag = secure ? '; Secure' : ''
  return `${cookieName}=${value}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly${secureFlag}; SameSite=Strict`
}

export function sessionCookie(value: string, maxAgeSeconds: number, secure: boolean): string {
  return namedSessionCookie(SESSION_COOKIE, value, maxAgeSeconds, secure)
}

export function marketingSessionCookie(value: string, maxAgeSeconds: number, secure: boolean): string {
  return namedSessionCookie(MARKETING_SESSION_COOKIE, value, maxAgeSeconds, secure)
}
