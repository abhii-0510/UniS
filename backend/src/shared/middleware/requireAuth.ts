import type { Request, Response, NextFunction } from 'express'

interface SessionData {
  userId?: string
  role?: string
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const session = req.session as SessionData
  if (!session.userId) {
    return res.status(401).json({ message: 'Authentication required' })
  }
  next()
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const session = req.session as SessionData
    if (!session.userId) {
      return res.status(401).json({ message: 'Authentication required' })
    }
    if (!roles.includes(session.role ?? '')) {
      return res.status(403).json({ message: 'Insufficient permissions' })
    }
    next()
  }
}
