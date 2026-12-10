import { Request, Response, NextFunction } from 'express'
import mongoose from 'mongoose'
import { verifyToken, TokenPayload } from '../utils/jwt'
import { isDbConnected } from '../config/db'

export interface AuthenticatedRequest extends Request {
  user?: TokenPayload
}

export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization
  let token: string | undefined

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1]
  } else if ((req as any).session?.token) {
    token = (req as any).session.token
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. No token provided.',
    })
  }

  const decoded = verifyToken(token)
  if (!decoded) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired session token.',
    })
  }

  // Reject stale in-memory session tokens (e.g. "user-student-...") after MongoDB connects
  if (isDbConnected() && !mongoose.isValidObjectId(decoded.userId)) {
    return res.status(401).json({
      success: false,
      message: 'Session updated. Please sign in again.',
    })
  }

  req.user = decoded
  next()
}

export function requireRole(...allowedRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' })
    }

    // Treat 'faculty' and 'employee' interchangeably for backward compatibility
    const userRole = req.user.role === 'employee' ? 'faculty' : req.user.role
    const normalizedAllowed = allowedRoles.map((r) => (r === 'employee' ? 'faculty' : r))

    if (!normalizedAllowed.includes(userRole) && !normalizedAllowed.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Access restricted to [${allowedRoles.join(', ')}]`,
      })
    }

    next()
  }
}
