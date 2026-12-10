import type { Request, Response, NextFunction } from 'express'
import { AppError } from '../../modules/auth/auth.service'
import { recordSystemError } from '../../middleware/requestMetrics'

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  console.error('[Error]', err.message)
  recordSystemError({
    method: req.method,
    path: req.originalUrl?.split('?')[0],
    statusCode: (err as AppError).statusCode ?? 500,
    message: process.env.NODE_ENV === 'production' ? 'Unhandled API error' : err.message,
  })

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ message: err.message })
  }

  // Prisma errors
  if (err.constructor.name === 'PrismaClientKnownRequestError') {
    const prismaErr = err as unknown as { code: string; meta?: { target?: string[] } }
    if (prismaErr.code === 'P2002') {
      return res.status(409).json({
        message: `A record with this ${prismaErr.meta?.target?.join(', ') ?? 'value'} already exists`,
      })
    }
    if (prismaErr.code === 'P2025') {
      return res.status(404).json({ message: 'Record not found' })
    }
  }

  // Validation errors
  if (err.name === 'ZodError') {
    return res.status(400).json({ message: 'Validation error', errors: err })
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid record identifier. Please refresh or sign in again.' })
  }

  // Generic
  const status = (err as AppError).statusCode ?? 500
  return res.status(status).json({
    message: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
  })
}
