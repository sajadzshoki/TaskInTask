import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { ApiError } from './errors.js'

/** Name of the cookie that holds the session token. */
export const SESSION_COOKIE = 'task_session'
/** A session lasts one week. After that the password is requested again. */
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60

const MIN_SECRET_LENGTH = 32
const MAX_TOKEN_LENGTH = 512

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

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest()
}

/** Compares in constant time. Both sides are hashed first, so their lengths always match. */
export function passwordMatches(config: AuthConfig, candidate: string): boolean {
  return timingSafeEqual(sha256(candidate), sha256(config.password))
}

/**
 * The signing key depends on the secret and on the current password. Changing
 * either value therefore makes every existing session invalid.
 */
function signingKey(config: AuthConfig): Buffer {
  return createHmac('sha256', config.secret).update(`session:${config.password}`, 'utf8').digest()
}

function sign(config: AuthConfig, payload: string): string {
  return createHmac('sha256', signingKey(config)).update(payload, 'utf8').digest('base64url')
}

/**
 * Token format: `<payload>.<signature>`. The payload is base64url JSON with a
 * random session id and an expiry (unix seconds). The signature is HMAC-SHA256.
 * Tokens are not stored anywhere; the server accepts only tokens it signed.
 */
export function createSessionToken(config: AuthConfig, nowMs = Date.now()): string {
  const claims = {
    sid: randomBytes(32).toString('base64url'),
    exp: Math.floor(nowMs / 1000) + SESSION_MAX_AGE_SECONDS,
  }
  const payload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url')
  return `${payload}.${sign(config, payload)}`
}

export function isValidSessionToken(
  config: AuthConfig,
  token: string | undefined,
  nowMs = Date.now(),
): boolean {
  if (!token || token.length > MAX_TOKEN_LENGTH) return false
  const dot = token.indexOf('.')
  if (dot <= 0) return false

  const payload = token.slice(0, dot)
  const actual = Buffer.from(token.slice(dot + 1), 'utf8')
  const expected = Buffer.from(sign(config, payload), 'utf8')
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

/** Returns the session token from a Cookie request header, if present. */
export function readSessionCookie(header: string | null): string | undefined {
  if (!header) return undefined
  const prefix = `${SESSION_COOKIE}=`
  for (const part of header.split(';')) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) return trimmed.slice(prefix.length)
  }
  return undefined
}

/**
 * HttpOnly: scripts cannot read the token. Secure: sent only over HTTPS.
 * SameSite=Strict: the browser does not send it on cross-site requests, which
 * blocks cross-site request forgery.
 */
export function sessionCookie(value: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=Strict`
}
