import { Response } from 'express'
import { AppValidationError } from '../services/academicService'

export function sendControllerError(res: Response, err: any) {
  if (err instanceof AppValidationError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.details ? { conflict: err.details, ...err.details } : {}),
    })
  }
  if (err?.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'A record with this unique identifier already exists.',
    })
  }
  return res.status(500).json({
    success: false,
    message: err?.message || 'Internal server error',
  })
}
