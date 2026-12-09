import jwt, { SignOptions } from 'jsonwebtoken'
import { UserRole } from '../models/User.model'

const IS_PROD = process.env.NODE_ENV === 'production'
if (IS_PROD && (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes('dev_bhoomi'))) {
  throw new Error('FATAL SECURITY ERROR: A strong JWT_SECRET must be set in production.')
}

const JWT_SECRET = process.env.JWT_SECRET || 'unis_super_secret_jwt_key_2026_dev_bhoomi'
const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || '7d') as SignOptions['expiresIn']

export interface TokenPayload {
  userId: string
  erpId: string
  email: string
  role: UserRole
  name: string
}

export function signToken(payload: TokenPayload): string {
  const options: SignOptions = {
    expiresIn: JWT_EXPIRES_IN,
  }
  return jwt.sign(payload, JWT_SECRET, options)
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as TokenPayload
  } catch (_err) {
    return null
  }
}
