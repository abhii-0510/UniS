import { Response } from 'express'
import { attendanceEngine } from '../../services/attendanceEngine.service'
import { sendControllerError } from '../../controllers/phase2.helpers'
import { AuthenticatedRequest } from '../../middleware/auth.middleware'
import { academicService, refId } from '../../services/academicService'

function extractDeviceFingerprint(req: AuthenticatedRequest): string {
  const clientFp = req.headers['x-device-fingerprint'] || req.body?.deviceFingerprint
  if (clientFp && typeof clientFp === 'string') return clientFp.slice(0, 128)
  const ip = req.ip || req.socket?.remoteAddress || ''
  const ua = req.headers['user-agent'] || ''
  return `${ip}|${ua}`.slice(0, 128)
}

function parseLocation(body: any) {
  const src = body?.location && typeof body.location === 'object' ? body.location : body
  return {
    latitude: src?.latitude !== undefined ? Number(src.latitude) : src?.lat !== undefined ? Number(src.lat) : undefined,
    longitude: src?.longitude !== undefined ? Number(src.longitude) : src?.lng !== undefined ? Number(src.lng) : undefined,
    accuracy: src?.accuracy !== undefined ? Number(src.accuracy) : src?.gpsAccuracy !== undefined ? Number(src.gpsAccuracy) : undefined,
    timestamp: src?.timestamp ?? src?.locationTimestamp ?? body?.locationTimestamp,
  }
}

export const attendanceEngineController = {
  // ─── Sessions ───────────────────────────────────────────────────────────────
  async createSession(req: AuthenticatedRequest, res: Response) {
    try {
      const actor = { userId: req.user!.userId, role: req.user!.role === 'employee' ? 'faculty' : req.user!.role }
      const data = await attendanceEngine.createSession(req.body, actor)
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async listSessions(req: AuthenticatedRequest, res: Response) {
    try {
      const { status, facultyId, subjectId, classroomId, programId, section } = req.query as any
      const role = req.user!.role === 'employee' ? 'faculty' : req.user!.role
      const effectiveFacultyId = role === 'faculty' ? (facultyId || req.user!.userId) : facultyId
      const data = await attendanceEngine.listSessions({
        status,
        facultyId: effectiveFacultyId,
        subjectId,
        classroomId,
        programId,
        section,
        userId: req.user!.userId,
        role,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getSession(req: AuthenticatedRequest, res: Response) {
    try {
      const session = await attendanceEngine.getSessionById(req.params.id)
      if (!session) return res.status(404).json({ success: false, message: 'Attendance session not found' })

      const role = req.user!.role === 'employee' ? 'faculty' : req.user!.role
      if (role === 'faculty' && refId(session.facultyId) !== req.user!.userId) {
        return res.status(403).json({ success: false, message: 'Forbidden: Not assigned to this session' })
      }
      if (role === 'student') {
        const enrollments = await academicService.listEnrollments({
          student: req.user!.userId,
          program: refId(session.programId),
          semester: refId(session.semesterId),
          section: session.section,
          status: 'active',
        })
        if (enrollments.length === 0) {
          return res.status(403).json({ success: false, message: 'Forbidden: Not enrolled in this class section' })
        }
      }

      return res.json({ success: true, data: session })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async startSession(req: AuthenticatedRequest, res: Response) {
    try {
      const actor = { userId: req.user!.userId, role: req.user!.role === 'employee' ? 'faculty' : req.user!.role }
      const data = await attendanceEngine.startSession(req.params.id, actor)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async pauseSession(req: AuthenticatedRequest, res: Response) {
    try {
      const actor = { userId: req.user!.userId, role: req.user!.role === 'employee' ? 'faculty' : req.user!.role }
      const data = await attendanceEngine.pauseSession(req.params.id, actor)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async resumeSession(req: AuthenticatedRequest, res: Response) {
    try {
      const actor = { userId: req.user!.userId, role: req.user!.role === 'employee' ? 'faculty' : req.user!.role }
      const data = await attendanceEngine.resumeSession(req.params.id, actor)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async endSession(req: AuthenticatedRequest, res: Response) {
    try {
      const actor = { userId: req.user!.userId, role: req.user!.role === 'employee' ? 'faculty' : req.user!.role }
      const markAbsent = req.body?.markUnmarkedAbsent !== false
      const data = await attendanceEngine.endSession(req.params.id, actor, markAbsent)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  // ─── Dynamic QR ─────────────────────────────────────────────────────────────
  async getQR(req: AuthenticatedRequest, res: Response) {
    try {
      const actor = { userId: req.user!.userId, role: req.user!.role === 'employee' ? 'faculty' : req.user!.role }
      const data = await attendanceEngine.rotateQRToken(req.params.id, actor)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async verifyQR(req: AuthenticatedRequest, res: Response) {
    try {
      const { sessionId, qrToken, qrPayload, challenge } = req.body
      const qrInput = qrPayload || qrToken || challenge || ''
      const data = await attendanceEngine.verifyQRSubmission({
        sessionId,
        qrInput,
        studentId: req.user!.userId,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  // ─── Location & Attendance Submission ──────────────────────────────────────
  async verifyLocation(req: AuthenticatedRequest, res: Response) {
    try {
      const { sessionId } = req.body
      const location = parseLocation(req.body)
      const data = await attendanceEngine.verifyStudentLocation({
        sessionId,
        studentId: req.user!.userId,
        location,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async markAttendance(req: AuthenticatedRequest, res: Response) {
    try {
      const { sessionId, qrToken, qrPassToken, qrPayload, challenge, facePassToken } = req.body
      const location = parseLocation(req.body)
      const data = await attendanceEngine.markAttendance({
        sessionId,
        studentId: req.user!.userId,
        qrToken: qrPayload || qrToken || challenge,
        qrPassToken,
        facePassToken,
        location,
        deviceFingerprint: extractDeviceFingerprint(req),
      })
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getFaceStatus(req: AuthenticatedRequest, res: Response) {
    try {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private')
      const data = await attendanceEngine.getStudentFaceStatus(req.user!.userId)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async enrollFace(req: AuthenticatedRequest, res: Response) {
    try {
      const { descriptor, snapshot, studentId } = req.body
      const actorRole = req.user!.role
      const targetStudentId = actorRole === 'admin' && studentId ? String(studentId) : req.user!.userId
      const data = await attendanceEngine.enrollStudentFace({
        studentId: targetStudentId,
        descriptor,
        snapshot,
        actorId: req.user!.userId,
        actorRole,
      })
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async adminGetStudentFaceStatus(req: AuthenticatedRequest, res: Response) {
    try {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private')
      const data = await attendanceEngine.getStudentFaceStatus(req.params.studentId)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async adminUpdateStudentFace(req: AuthenticatedRequest, res: Response) {
    try {
      const { descriptor, snapshot } = req.body
      const data = await attendanceEngine.enrollStudentFace({
        studentId: req.params.studentId,
        descriptor,
        snapshot,
        actorId: req.user!.userId,
        actorRole: req.user!.role,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async adminResetStudentFace(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await attendanceEngine.adminResetStudentFace({
        studentId: req.params.studentId,
        actorId: req.user!.userId,
        actorRole: req.user!.role,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async verifyFace(req: AuthenticatedRequest, res: Response) {
    try {
      const { sessionId, descriptor, livenessPassed, snapshot } = req.body
      const data = await attendanceEngine.verifyStudentFace({
        studentId: req.user!.userId,
        sessionId,
        descriptor,
        livenessPassed,
        snapshot,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getMyRecords(req: AuthenticatedRequest, res: Response) {
    try {
      const { subjectId, status, from, to } = req.query as any
      const targetStudentId =
        req.user!.role === 'admin' && req.query.studentId ? String(req.query.studentId) : req.user!.userId
      const data = await attendanceEngine.getStudentHistory(targetStudentId, { subjectId, status, from, to })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getMySummary(req: AuthenticatedRequest, res: Response) {
    try {
      const targetStudentId =
        req.user!.role === 'admin' && req.query.studentId ? String(req.query.studentId) : req.user!.userId
      const data = await attendanceEngine.getStudentSummary(targetStudentId)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  // ─── Faculty Live Monitoring & Corrections ──────────────────────────────────
  async getSessionRecords(req: AuthenticatedRequest, res: Response) {
    try {
      const actor = { userId: req.user!.userId, role: req.user!.role === 'employee' ? 'faculty' : req.user!.role }
      const data = await attendanceEngine.getSessionRecords(req.params.id, actor)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async manualMark(req: AuthenticatedRequest, res: Response) {
    try {
      const { sessionId, studentId, status, reason } = req.body
      const actor = { userId: req.user!.userId, role: req.user!.role === 'employee' ? 'faculty' : req.user!.role }
      const data = await attendanceEngine.manualMarkAttendance({
        sessionId,
        studentId,
        status,
        reason,
        actor,
      })
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async correctRecord(req: AuthenticatedRequest, res: Response) {
    try {
      const { status, newStatus, reason } = req.body
      const actor = { userId: req.user!.userId, role: req.user!.role === 'employee' ? 'faculty' : req.user!.role }
      const data = await attendanceEngine.correctAttendanceRecord({
        recordId: req.params.id,
        newStatus: newStatus || status,
        reason,
        actor,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getFacultyHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const { subjectId, status, from, to } = req.query as any
      const targetFaculty =
        req.user!.role === 'admin' && req.query.facultyId ? String(req.query.facultyId) : req.user!.userId
      const data = await attendanceEngine.getFacultyHistory(targetFaculty, { subjectId, status, from, to })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  // ─── Admin Oversight, Reports & Audit Logs ──────────────────────────────────
  async getAdminOverview(_req: AuthenticatedRequest, res: Response) {
    try {
      const data = await attendanceEngine.getAdminOverview()
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getAdminReports(_req: AuthenticatedRequest, res: Response) {
    try {
      const data = await attendanceEngine.getAdminReports()
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getAuditLogs(req: AuthenticatedRequest, res: Response) {
    try {
      const { sessionId, action, limit } = req.query as any
      const data = await attendanceEngine.getAuditLogs({
        sessionId,
        action,
        limit: limit ? parseInt(limit, 10) : 100,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  // ─── Legacy Geofence Policy Endpoints (Phase 1 compatibility) ──────────────
  async getGeofence(_req: AuthenticatedRequest, res: Response) {
    return res.json(attendanceEngine.memStore.geofencePolicy)
  },

  async updateGeofence(req: AuthenticatedRequest, res: Response) {
    const { name, latitude, longitude, radiusMeters } = req.body
    attendanceEngine.memStore.geofencePolicy = {
      ...attendanceEngine.memStore.geofencePolicy,
      ...(name ? { name } : {}),
      ...(latitude !== undefined ? { latitude: Number(latitude) } : {}),
      ...(longitude !== undefined ? { longitude: Number(longitude) } : {}),
      ...(radiusMeters !== undefined ? { radiusMeters: Number(radiusMeters) } : {}),
    }
    return res.json(attendanceEngine.memStore.geofencePolicy)
  },
}
