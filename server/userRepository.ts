import { randomInt, randomUUID } from 'node:crypto'
import { normalizeIranPhone } from '../shared/phone.js'
import { ensureSchema, getDb } from './db.js'
import { ApiError } from './errors.js'
import { hashOtp, hashPassword, verifyOtp, verifyPassword } from './password.js'

export interface UserRecord {
  id: string
  phone: string
  name: string
  createdAt: string
  updatedAt: string
}

interface UserRow {
  id: string
  phone: string
  name: string
  password_hash: string
  created_at: string
  updated_at: string
}

interface OtpRow {
  phone: string
  code_hash: string
  expires_at: string
  attempts: number
  created_at: string
}

export const MAX_USER_NAME_LENGTH = 80
export const MIN_PASSWORD_LENGTH = 6
export const MAX_PASSWORD_LENGTH = 200
export const OTP_TTL_MS = 5 * 60 * 1000
export const OTP_MAX_ATTEMPTS = 5

const now = () => new Date().toISOString()

async function database() {
  await ensureSchema()
  return getDb()
}

function toUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function requireNormalizedPhone(raw: unknown): string {
  if (typeof raw !== 'string') throw new ApiError(400, 'invalid_phone')
  const phone = normalizeIranPhone(raw)
  if (!phone) throw new ApiError(400, 'invalid_phone')
  return phone
}

export function requireUserName(raw: unknown): string {
  if (typeof raw !== 'string') throw new ApiError(400, 'invalid_name')
  const name = raw.trim()
  if (name === '' || name.length > MAX_USER_NAME_LENGTH) throw new ApiError(400, 'invalid_name')
  return name
}

export function requirePassword(raw: unknown): string {
  if (typeof raw !== 'string') throw new ApiError(400, 'invalid_password')
  if (raw.length < MIN_PASSWORD_LENGTH || raw.length > MAX_PASSWORD_LENGTH) {
    throw new ApiError(400, 'invalid_password')
  }
  return raw
}

export async function findUserByPhone(
  phone: string,
): Promise<(UserRecord & { passwordHash: string }) | null> {
  const db = await database()
  const result = await db.execute({ sql: 'SELECT * FROM users WHERE phone = ? LIMIT 1', args: [phone] })
  const row = result.rows[0] as unknown as UserRow | undefined
  if (!row) return null
  return { ...toUser(row), passwordHash: row.password_hash }
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  const db = await database()
  const result = await db.execute({ sql: 'SELECT * FROM users WHERE id = ? LIMIT 1', args: [id] })
  const row = result.rows[0] as unknown as UserRow | undefined
  return row ? toUser(row) : null
}

export async function createUser(input: {
  phone: string
  name: string
  password: string
}): Promise<UserRecord> {
  const existing = await findUserByPhone(input.phone)
  if (existing) throw new ApiError(409, 'phone_taken')

  const id = randomUUID()
  const stamp = now()
  const passwordHash = await hashPassword(input.password)
  const db = await database()
  await db.execute({
    sql: `INSERT INTO users (id, phone, name, password_hash, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [id, input.phone, input.name, passwordHash, stamp, stamp],
  })
  return { id, phone: input.phone, name: input.name, createdAt: stamp, updatedAt: stamp }
}

export async function authenticateUser(phone: string, password: string): Promise<UserRecord> {
  const user = await findUserByPhone(phone)
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new ApiError(401, 'invalid_credentials')
  }
  return {
    id: user.id,
    phone: user.phone,
    name: user.name,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

function generateOtpCode(): string {
  return String(randomInt(100000, 1000000))
}

/**
 * Creates a reset OTP when the phone exists. Returns the plaintext code for SMS
 * sending, or null when the phone is unknown (caller still returns a generic OK).
 */
export async function createAndStoreOtp(phone: string): Promise<string | null> {
  const user = await findUserByPhone(phone)
  if (!user) return null

  const code = generateOtpCode()
  const codeHash = await hashOtp(code)
  const stamp = now()
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString()
  const db = await database()
  await db.execute({
    sql: `INSERT INTO password_reset_otps (phone, code_hash, expires_at, attempts, created_at)
          VALUES (?, ?, ?, 0, ?)
          ON CONFLICT(phone) DO UPDATE SET
            code_hash = excluded.code_hash,
            expires_at = excluded.expires_at,
            attempts = 0,
            created_at = excluded.created_at`,
    args: [phone, codeHash, expiresAt, stamp],
  })
  return code
}

export async function resetPasswordWithOtp(input: {
  phone: string
  code: string
  password: string
}): Promise<void> {
  const db = await database()
  const result = await db.execute({
    sql: 'SELECT * FROM password_reset_otps WHERE phone = ? LIMIT 1',
    args: [input.phone],
  })
  const row = result.rows[0] as unknown as OtpRow | undefined
  if (!row) throw new ApiError(400, 'invalid_otp')
  if (row.attempts >= OTP_MAX_ATTEMPTS) throw new ApiError(400, 'otp_locked')
  if (Date.parse(row.expires_at) <= Date.now()) throw new ApiError(400, 'otp_expired')

  const ok = await verifyOtp(input.code.trim(), row.code_hash)
  if (!ok) {
    await db.execute({
      sql: 'UPDATE password_reset_otps SET attempts = attempts + 1 WHERE phone = ?',
      args: [input.phone],
    })
    throw new ApiError(400, 'invalid_otp')
  }

  const user = await findUserByPhone(input.phone)
  if (!user) throw new ApiError(400, 'invalid_otp')

  const passwordHash = await hashPassword(input.password)
  const stamp = now()
  await db.execute({
    sql: 'UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?',
    args: [passwordHash, stamp, user.id],
  })
  await db.execute({
    sql: 'DELETE FROM password_reset_otps WHERE phone = ?',
    args: [input.phone],
  })
}
