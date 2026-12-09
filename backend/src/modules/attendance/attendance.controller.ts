import type { Request, Response, NextFunction } from 'express'
import { AttendanceService } from './attendance.service'
import { z } from 'zod'

const sessionSchema = z.object({
  classAssignmentId: z.string(),
  scheduledAt: z.string(),
})

const markSchema = z.object({
  challenge: z.string().min(1),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  accuracy: z.number().optional(),
})

interface SessionData {
  userId?: string
  role?: string
}

export async function createSession(req: Request, res: Response, next: NextFunction) {
  try {
    const body = sessionSchema.parse(req.body)
    const session = req.session as SessionData
    const result = await AttendanceService.createSession(
      body.classAssignmentId,
      session.userId!,
      body.scheduledAt
    )
    res.status(201).json(result)
  } catch (err) {
    next(err)
  }
}

export async function openSession(req: Request, res: Response, next: NextFunction) {
  try {
    const session = req.session as SessionData
    const result = await AttendanceService.openSession(req.params.id, session.userId!)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function closeSession(req: Request, res: Response, next: NextFunction) {
  try {
    const session = req.session as SessionData
    const result = await AttendanceService.closeSession(req.params.id, session.userId!)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function getChallenge(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await AttendanceService.getChallenge(req.params.id)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function markAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const body = markSchema.parse(req.body)
    const session = req.session as SessionData
    const result = await AttendanceService.markAttendance(
      req.params.id,
      session.userId!,
      body.challenge,
      { lat: body.latitude, lng: body.longitude, accuracy: body.accuracy },
      req.ip ?? ''
    )
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function getRecords(req: Request, res: Response, next: NextFunction) {
  try {
    const records = await AttendanceService.getRecords(req.params.id)
    res.json(records)
  } catch (err) {
    next(err)
  }
}

export async function finalizeSession(req: Request, res: Response, next: NextFunction) {
  try {
    const session = req.session as SessionData
    const result = await AttendanceService.finalizeSession(req.params.id, session.userId!)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

// ─── Dashboard handlers ───────────────────────────────────────────────────────

export async function getEmployeeDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const session = req.session as SessionData
    const data = await AttendanceService.getEmployeeDashboard(session.userId!)
    res.json(data)
  } catch (err) {
    next(err)
  }
}

export async function getStudentDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const session = req.session as SessionData
    const data = await AttendanceService.getStudentDashboard(session.userId!)
    res.json(data)
  } catch (err) {
    next(err)
  }
}

export async function getParentDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const session = req.session as SessionData
    const data = await AttendanceService.getParentDashboard(session.userId!)
    res.json(data)
  } catch (err) {
    next(err)
  }
}

// ─── Geofence handlers ────────────────────────────────────────────────────────

export async function getGeofence(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await AttendanceService.getGeofencePolicy()
    res.json(data)
  } catch (err) {
    next(err)
  }
}

export async function updateGeofence(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string(),
      latitude: z.number(),
      longitude: z.number(),
      radiusMeters: z.number().positive(),
    })
    const body = schema.parse(req.body)
    const result = await AttendanceService.updateGeofencePolicy(body)
    res.json(result)
  } catch (err) {
    next(err)
  }
}
