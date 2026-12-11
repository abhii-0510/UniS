import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import mongoose from 'mongoose'
import { v4 as uuidv4 } from 'uuid'
import { AttendanceSessionModel, SessionStatus } from '../models/AttendanceSession.model'
import { AttendanceRecordModel, AttendanceStatus, VerificationStatus } from '../models/AttendanceRecord.model'
import { QRTokenModel } from '../models/QRToken.model'
import { AttendanceAuditLogModel } from '../models/AttendanceAuditLog.model'
import { ClassroomModel } from '../models/Classroom.model'
import { EnrollmentModel } from '../models/Enrollment.model'
import { SubjectModel } from '../models/Subject.model'
import { isDbConnected } from '../config/db'
import { haversineDistance } from '../shared/utils/haversine'
import { academicService, AppValidationError, refId } from './academicService'
import { userService } from './userService'
import { auditService } from '../modules/audit/audit.service'
import { clearReportCache } from '../modules/reporting/reporting.store'

// Lazy socket accessor avoids circular import issues during test bootstrap
let socketEmitter: ((room: string, event: string, payload: any) => void) | null = null
export function registerAttendanceSocketEmitter(fn: (room: string, event: string, payload: any) => void) {
  socketEmitter = fn
}

let attendanceEventHook: ((event: any) => Promise<void> | void) | null = null
export function registerAttendanceEventHook(fn: (event: any) => Promise<void> | void) {
  attendanceEventHook = fn
}
function fireAttendanceEvent(event: any) {
  clearReportCache()
  if (attendanceEventHook) {
    Promise.resolve(attendanceEventHook(event)).catch(() => {})
  }
}

function emitRoom(room: string, event: string, payload: any) {
  if (socketEmitter) {
    try {
      socketEmitter(room, event, payload)
    } catch (_e) {}
  }
}

function emitSessionLifecycle(sessionId: string, event: string, payload: any) {
  emitRoom(`session:${sessionId}`, event, payload)
  emitRoom('role:student', event, payload)
  emitRoom('role:faculty', event, payload)
  emitRoom('role:admin', event, payload)
}

export function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex')
}

// Per-(sessionId:studentId) mutex to serialize simultaneous attendance submissions
const submissionLocks = new Map<string, Promise<void>>()
async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  while (submissionLocks.has(key)) {
    await submissionLocks.get(key)
  }
  let release!: () => void
  const p = new Promise<void>((res) => {
    release = res
  })
  submissionLocks.set(key, p)
  try {
    return await fn()
  } finally {
    submissionLocks.delete(key)
    release()
  }
}

// Track failed attempts & QR passes for security & multi-step verification
interface QRPassEntry {
  passHash: string
  sessionId: string
  studentId: string
  tokenHash: string
  expiresAt: Date
  consumed: boolean
}

interface FacePassEntry {
  passHash: string
  sessionId?: string
  studentId: string
  confidenceScore: number
  method: string
  expiresAt: Date
  consumed: boolean
}

interface FaceTemplateEntry {
  descriptor: number[]
  enrolledAt: Date
  snapshot?: string
}

const FACE_MATCH_THRESHOLD = 0.78
const FACE_STORE_FILE = path.resolve(__dirname, '../../data/face-templates.json')

function loadPersistedFaceTemplates(
  target: Map<string, FaceTemplateEntry>,
  resets: Map<string, Date>
) {
  if (process.env.NODE_ENV === 'test') return
  try {
    if (!fs.existsSync(FACE_STORE_FILE)) return
    const raw = JSON.parse(fs.readFileSync(FACE_STORE_FILE, 'utf-8'))
    if (raw && typeof raw === 'object') {
      if (raw._adminResets && typeof raw._adminResets === 'object') {
        for (const [sid, ts] of Object.entries<any>(raw._adminResets)) {
          if (ts) resets.set(sid, new Date(ts))
        }
      }
      for (const [sid, val] of Object.entries<any>(raw)) {
        if (sid === '_adminResets') continue
        if (Array.isArray(val?.descriptor) && val.descriptor.length >= 16) {
          target.set(sid, {
            descriptor: val.descriptor,
            enrolledAt: val.enrolledAt ? new Date(val.enrolledAt) : new Date(),
            snapshot: typeof val.snapshot === 'string' ? val.snapshot : '',
          })
        }
      }
    }
  } catch {
    // Ignore corrupt cache file cleanly
  }
}

function savePersistedFaceTemplates(
  source: Map<string, FaceTemplateEntry>,
  resets: Map<string, Date>
) {
  if (process.env.NODE_ENV === 'test') return
  try {
    fs.mkdirSync(path.dirname(FACE_STORE_FILE), { recursive: true })
    const out: Record<string, any> = {}
    for (const [sid, tpl] of source.entries()) {
      out[sid] = {
        descriptor: tpl.descriptor,
        enrolledAt: tpl.enrolledAt instanceof Date ? tpl.enrolledAt.toISOString() : tpl.enrolledAt,
        snapshot: tpl.snapshot || '',
      }
    }
    const adminResets: Record<string, string> = {}
    for (const [sid, dt] of resets.entries()) {
      adminResets[sid] = dt instanceof Date ? dt.toISOString() : String(dt)
    }
    out._adminResets = adminResets
    fs.writeFileSync(FACE_STORE_FILE, JSON.stringify(out), 'utf-8')
  } catch {
    // Best-effort local persistence in memory mode
  }
}

function normalizeFaceDescriptor(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length < 16 || raw.length > 512) {
    throw new AppValidationError('A valid face biometric descriptor (16-512 features) is required.', 400, {
      code: 'INVALID_FACE_DESCRIPTOR',
    })
  }
  const vec = raw.map((v) => Number(v))
  if (vec.some((v) => !Number.isFinite(v))) {
    throw new AppValidationError('Face descriptor contains non-numeric values.', 400, {
      code: 'INVALID_FACE_DESCRIPTOR',
    })
  }
  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0))
  if (norm < 1e-6) {
    throw new AppValidationError('Captured frame was too dark or blank. Please face the camera cleanly.', 400, {
      code: 'BLANK_FACE_FRAME',
    })
  }
  return vec.map((v) => v / norm)
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length)
  if (len === 0) return 0
  let dot = 0
  for (let i = 0; i < len; i++) dot += a[i] * b[i]
  return Math.max(-1, Math.min(1, dot))
}

const memStore = {
  sessions: [] as any[],
  records: [] as any[],
  qrTokens: [] as any[],
  auditLogs: [] as any[],
  qrPasses: new Map<string, QRPassEntry>(),
  faceTemplates: new Map<string, FaceTemplateEntry>(),
  adminResets: new Map<string, Date>(),
  facePasses: new Map<string, FacePassEntry>(),
  failedAttempts: new Map<string, number>(), // key: `${sessionId}:${studentId}`
  geofencePolicy: {
    id: 'default-policy',
    name: process.env.CAMPUS_LOCATION || 'Main Academic Block',
    latitude: Number(process.env.CAMPUS_LAT) || 30.3860,
    longitude: Number(process.env.CAMPUS_LNG) || 77.9410,
    radiusMeters: 40,
    // Default 150m in tests; 2500m in live/production so desktop Wi-Fi/ISP geolocation works cleanly
    maxGpsAccuracyMeters: Number(process.env.MAX_GPS_ACCURACY_METERS) || (process.env.NODE_ENV === 'test' ? 150 : 2500),
    maxLocationAgeMs: 120000,
    isActive: true,
  },
}

loadPersistedFaceTemplates(memStore.faceTemplates, memStore.adminResets)

function genId(prefix: string) {
  return `${prefix}-${uuidv4().slice(0, 8)}`
}

function genSessionCode() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase()
  return `ATT-${datePart}-${rand}`
}

export interface LocationInput {
  latitude?: number
  longitude?: number
  accuracy?: number
  timestamp?: number | string | Date
}

export const attendanceEngine = {
  memStore,

  // ─── Audit Log Writer ───────────────────────────────────────────────────────
  async recordAudit(params: {
    actorId: string
    studentId?: string | null
    sessionId?: string | null
    action: string
    oldValue?: any
    newValue?: any
    reason?: string
    metadata?: any
  }) {
    const entry = {
      _id: genId('audit'),
      actorId: params.actorId,
      studentId: params.studentId || null,
      sessionId: params.sessionId || null,
      action: params.action.toUpperCase(),
      oldValue: params.oldValue ?? null,
      newValue: params.newValue ?? null,
      reason: params.reason || '',
      metadata: params.metadata || null,
      timestamp: new Date(),
    }

    if (isDbConnected()) {
      try {
        const created = await AttendanceAuditLogModel.create({
          actorId: params.actorId,
          studentId: params.studentId || null,
          sessionId: params.sessionId || null,
          action: entry.action,
          oldValue: entry.oldValue,
          newValue: entry.newValue,
          reason: entry.reason,
          metadata: entry.metadata,
          timestamp: entry.timestamp,
        })
        auditService
          .log({
            actorId: params.actorId,
            actorRole: entry.action === 'ATTENDANCE_MARKED' ? 'student' : 'faculty',
            action: entry.action,
            targetEntity: entry.sessionId ? 'AttendanceSession' : 'AttendanceRecord',
            targetId: params.sessionId || params.studentId || null,
            beforeValue: entry.oldValue,
            afterValue: entry.newValue,
            outcome: entry.action.includes('FAILED') || entry.action.includes('REJECTED') ? 'denied' : 'success',
            reason: entry.reason,
            metadata: entry.metadata,
          })
          .catch(() => {})
        return created.toJSON()
      } catch (_e) {}
    }

    memStore.auditLogs.unshift(entry)
    auditService
      .log({
        actorId: params.actorId,
        actorRole: entry.action === 'ATTENDANCE_MARKED' ? 'student' : 'faculty',
        action: entry.action,
        targetEntity: entry.sessionId ? 'AttendanceSession' : 'AttendanceRecord',
        targetId: params.sessionId || params.studentId || null,
        beforeValue: entry.oldValue,
        afterValue: entry.newValue,
        outcome: entry.action.includes('FAILED') || entry.action.includes('REJECTED') ? 'denied' : 'success',
        reason: entry.reason,
        metadata: entry.metadata,
      })
      .catch(() => {})
    return entry
  },

  // ─── Hydration Helpers ──────────────────────────────────────────────────────
  async _hydrateSessions(rawList: any[]) {
    if (isDbConnected()) return rawList

    const [subs, rooms, progs, sems, users] = await Promise.all([
      academicService.listSubjects({}),
      academicService.listClassrooms({}),
      academicService.listPrograms({}),
      academicService.listSemesters({}),
      userService.getAllUsersRaw(),
    ])
    const subMap = new Map(subs.map((s) => [refId(s), s]))
    const roomMap = new Map(rooms.map((r) => [refId(r), r]))
    const progMap = new Map(progs.map((p) => [refId(p), p]))
    const semMap = new Map(sems.map((s) => [refId(s), s]))
    const userMap = new Map(users.map((u) => [refId(u), u]))

    return rawList.map((s) => {
      const recs = memStore.records.filter((r) => refId(r.sessionId) === refId(s))
      return {
        ...s,
        subjectId: subMap.get(refId(s.subjectId)) || s.subjectId,
        classroomId: roomMap.get(refId(s.classroomId)) || s.classroomId,
        programId: progMap.get(refId(s.programId)) || s.programId,
        semesterId: semMap.get(refId(s.semesterId)) || s.semesterId,
        facultyId: userMap.get(refId(s.facultyId)) || s.facultyId,
        stats: this._computeStats(recs),
      }
    })
  },

  _computeStats(records: any[]) {
    return {
      total: records.length,
      present: records.filter((r) => r.status === 'present').length,
      late: records.filter((r) => r.status === 'late').length,
      absent: records.filter((r) => r.status === 'absent').length,
      excused: records.filter((r) => r.status === 'excused').length,
      rejected: records.filter((r) => r.status === 'rejected').length,
      suspicious: records.filter((r) => r.verificationStatus === 'suspicious').length,
      needsReview: records.filter((r) => r.verificationStatus === 'needs_review').length,
    }
  },

  async _getRawSession(id: string) {
    if (isDbConnected()) {
      return await AttendanceSessionModel.findById(id).lean()
    }
    return memStore.sessions.find((s) => refId(s) === id) || null
  },

  // ─── Create Session ─────────────────────────────────────────────────────────
  async createSession(data: any, actor: { userId: string; role: string }) {
    const { subjectId, classroomId, section, timetableEntryId } = data
    if (!subjectId || !classroomId || !section) {
      throw new AppValidationError('subjectId, classroomId and section are required.', 400)
    }

    const cleanSection = section.trim().toUpperCase()
    const [subject, classroom] = await Promise.all([
      academicService.getSubjectById(refId(subjectId)),
      academicService.getClassroomById(refId(classroomId)),
    ])
    if (!subject) throw new AppValidationError('Referenced subject not found.', 404)
    if (subject.status === 'inactive') throw new AppValidationError('Subject is inactive.', 400)
    if (!classroom) throw new AppValidationError('Referenced classroom not found.', 404)
    if (classroom.status === 'maintenance') {
      throw new AppValidationError(`Classroom ${classroom.roomNumber} is currently under maintenance.`, 400)
    }

    const isAdmin = actor.role === 'admin'
    const assignedFacultyId = refId(subject.assignedFaculty)
    const targetFacultyId = data.facultyId && isAdmin ? refId(data.facultyId) : assignedFacultyId || actor.userId

    if (!isAdmin) {
      if (!assignedFacultyId || assignedFacultyId !== actor.userId) {
        throw new AppValidationError(
          'Forbidden: You can only create attendance sessions for subjects assigned to you.',
          403
        )
      }
    }

    const programId = data.programId ? refId(data.programId) : refId(subject.program)
    const semesterId = data.semesterId ? refId(data.semesterId) : refId(subject.semester)

    if (refId(subject.program) !== programId || refId(subject.semester) !== semesterId) {
      throw new AppValidationError('Subject does not belong to the selected program and semester.', 400)
    }

    const semester = await academicService.getSemesterById(semesterId)
    if (!semester || semester.status === 'completed') {
      throw new AppValidationError('Sessions cannot be created for an inactive or completed academic semester.', 400)
    }

    if (timetableEntryId) {
      const entries = await academicService.listTimetable({ status: 'active' })
      const matched = entries.find((t) => refId(t) === refId(timetableEntryId))
      if (!matched) throw new AppValidationError('Referenced timetable entry does not exist.', 404)
      if (
        refId(matched.subject) !== refId(subjectId) ||
        refId(matched.classroom) !== refId(classroomId) ||
        matched.section.toUpperCase() !== cleanSection
      ) {
        throw new AppValidationError('Session subject, classroom, and section must match the timetable entry.', 400)
      }
    }

    // Time window validation
    const now = new Date()
    const startTime = data.startTime ? new Date(data.startTime) : now
    const endTime = data.endTime ? new Date(data.endTime) : new Date(startTime.getTime() + 50 * 60000)
    const lateWindowMinutes = data.lateWindowMinutes !== undefined ? Number(data.lateWindowMinutes) : 10
    const lateWindowEnd = data.lateWindowEnd
      ? new Date(data.lateWindowEnd)
      : new Date(endTime.getTime() + lateWindowMinutes * 60000)

    if (isNaN(startTime.getTime()) || isNaN(endTime.getTime()) || isNaN(lateWindowEnd.getTime())) {
      throw new AppValidationError('Invalid session date/time format.', 400)
    }
    if (startTime >= endTime) {
      throw new AppValidationError('Attendance closing time (endTime) must be strictly after startTime.', 400)
    }
    if (lateWindowEnd < endTime) {
      throw new AppValidationError('Late window end must be on or after closing time (endTime).', 400)
    }

    // Conflicting active/paused session check
    const existingSessions = await this.listSessionsRaw({ statusIn: ['active', 'paused'] })
    const clash = existingSessions.find(
      (s) =>
        refId(s.classroomId) === refId(classroomId) ||
        refId(s.facultyId) === targetFacultyId ||
        (refId(s.subjectId) === refId(subjectId) && s.section.toUpperCase() === cleanSection)
    )
    if (clash) {
      throw new AppValidationError(
        `A conflicting live session (${clash.sessionCode}) is already open for this classroom, faculty, or section.`,
        409
      )
    }

    const geofenceEnabled = data.geofenceEnabled !== undefined ? Boolean(data.geofenceEnabled) : true
    const qrEnabled = data.qrEnabled !== undefined ? Boolean(data.qrEnabled) : true
    const faceVerificationEnabled = Boolean(data.faceVerificationEnabled)
    const rawRadius =
      data.geofenceRadius !== undefined && data.geofenceRadius !== ''
        ? Number(data.geofenceRadius)
        : Math.min(40, Number(classroom.geofenceRadius) || 40)
    if (Number.isNaN(rawRadius) || rawRadius < 5 || rawRadius > 40) {
      throw new AppValidationError('Geofence radius must be between 5 and 40 meters (maximum 40m).', 400)
    }
    const geofenceRadius = rawRadius
    const qrRotationInterval = Number(data.qrRotationInterval) || 30
    // Default 150m: tolerates desktop Wi-Fi/IP triangulation (100-200m typical)
    const maxGpsAccuracyMeters = Number(data.maxGpsAccuracyMeters) || Number(process.env.MAX_GPS_ACCURACY_METERS) || (process.env.NODE_ENV === 'test' ? 150 : 2500)
    const maxLocationAgeMs = Number(data.maxLocationAgeMs) || 120000

    const hasLat = data.latitude !== undefined && data.latitude !== '' && !Number.isNaN(Number(data.latitude))
    const hasLng = data.longitude !== undefined && data.longitude !== '' && !Number.isNaN(Number(data.longitude))
    const sessionLatitude = hasLat ? Number(data.latitude) : null
    const sessionLongitude = hasLng ? Number(data.longitude) : null

    if (
      geofenceEnabled &&
      sessionLatitude === null &&
      (classroom.latitude === undefined || classroom.longitude === undefined)
    ) {
      throw new AppValidationError('Classroom GPS coordinates are not configured.', 400)
    }

    const initialStatus: SessionStatus = data.autoStart ? 'active' : 'scheduled'
    const sessionCode = genSessionCode()

    let created: any
    if (isDbConnected()) {
      const doc = await AttendanceSessionModel.create({
        sessionCode,
        subjectId: refId(subjectId),
        facultyId: targetFacultyId,
        classroomId: refId(classroomId),
        programId,
        semesterId,
        section: cleanSection,
        timetableEntryId: timetableEntryId ? refId(timetableEntryId) : null,
        startTime,
        endTime,
        lateWindowEnd,
        status: initialStatus,
        geofenceEnabled,
        qrEnabled,
        faceVerificationEnabled,
        geofenceRadius,
        sessionLatitude,
        sessionLongitude,
        qrRotationInterval,
        maxGpsAccuracyMeters,
        maxLocationAgeMs,
        startedAt: initialStatus === 'active' ? new Date() : null,
      })
      created = doc.toJSON()
    } else {
      const id = genId('sess')
      created = {
        _id: id,
        id,
        sessionCode,
        subjectId: refId(subjectId),
        facultyId: targetFacultyId,
        classroomId: refId(classroomId),
        programId,
        semesterId,
        section: cleanSection,
        timetableEntryId: timetableEntryId ? refId(timetableEntryId) : null,
        startTime,
        endTime,
        lateWindowEnd,
        status: initialStatus,
        geofenceEnabled,
        qrEnabled,
        faceVerificationEnabled,
        geofenceRadius,
        sessionLatitude,
        sessionLongitude,
        qrRotationInterval,
        maxGpsAccuracyMeters,
        maxLocationAgeMs,
        startedAt: initialStatus === 'active' ? new Date() : null,
        endedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      memStore.sessions.unshift(created)
    }

    await this.recordAudit({
      actorId: actor.userId,
      sessionId: refId(created),
      action: 'SESSION_CREATED',
      newValue: { sessionCode, status: initialStatus, section: cleanSection },
      reason: 'Attendance session initialized',
    })

    if (initialStatus === 'active') {
      if (qrEnabled) {
        await this.rotateQRToken(refId(created), actor)
      }
      const sid = refId(created)
      emitSessionLifecycle(sid, 'session:started', {
        sessionId: sid,
        status: 'active',
        section: created.section,
        programId: refId(created.programId),
        semesterId: refId(created.semesterId),
      })
      fireAttendanceEvent({
        type: 'SESSION_STARTED',
        sessionId: sid,
        sessionCode,
        programId: refId(created.programId),
        semesterId: refId(created.semesterId),
        section: created.section,
      })
    } else {
      emitSessionLifecycle(refId(created), 'session:created', {
        sessionId: refId(created),
        status: initialStatus,
        section: created.section,
      })
    }

    return await this.getSessionById(refId(created))
  },

  async listSessionsRaw(filter: { statusIn?: string[]; facultyId?: string } = {}) {
    if (isDbConnected()) {
      const q: any = {}
      if (filter.statusIn) q.status = { $in: filter.statusIn }
      if (filter.facultyId) q.facultyId = filter.facultyId
      return await AttendanceSessionModel.find(q).lean()
    }
    return memStore.sessions.filter(
      (s) =>
        (!filter.statusIn || filter.statusIn.includes(s.status)) &&
        (!filter.facultyId || refId(s.facultyId) === filter.facultyId)
    )
  },

  async listSessions(filters: {
    status?: string
    facultyId?: string
    subjectId?: string
    classroomId?: string
    programId?: string
    section?: string
    userId?: string
    role?: string
  }) {
    let sessions: any[] = []
    if (isDbConnected()) {
      const q: any = {}
      if (filters.status) {
        const statuses = filters.status.split(',').map((s) => s.trim()).filter(Boolean)
        q.status = statuses.length > 1 ? { $in: statuses } : statuses[0]
      }
      if (filters.facultyId) q.facultyId = filters.facultyId
      if (filters.subjectId) q.subjectId = filters.subjectId
      if (filters.classroomId) q.classroomId = filters.classroomId
      if (filters.programId) q.programId = filters.programId
      if (filters.section) q.section = filters.section.toUpperCase()

      if (filters.role === 'student' && filters.userId) {
        const studentEnrs = await EnrollmentModel.find({
          student: filters.userId,
          status: 'active',
        })
          .select('program semester section')
          .lean()
        if (studentEnrs.length === 0) return []
        q.$or = studentEnrs.map((e: any) => ({
          programId: e.program,
          semesterId: e.semester,
          section: String(e.section || '').toUpperCase(),
        }))
      }

      const docs = await AttendanceSessionModel.find(q)
        .populate('subjectId', 'name code credits subjectType')
        .populate('facultyId', 'name email erpId department')
        .populate('classroomId', 'roomNumber building floor locationName capacity geofenceRadius latitude longitude')
        .populate('programId', 'name code department')
        .populate('semesterId', 'name semesterNumber')
        .sort({ createdAt: -1 })
        .lean()

      if (docs.length === 0) return []

      const docIds = docs.map((d) => d._id)
      const [statsAgg, studentRecs] = await Promise.all([
        AttendanceRecordModel.aggregate([
          { $match: { sessionId: { $in: docIds } } },
          {
            $group: {
              _id: '$sessionId',
              total: { $sum: 1 },
              present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
              late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
              absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
              excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
              rejected: { $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } },
              suspicious: { $sum: { $cond: [{ $eq: ['$verificationStatus', 'suspicious'] }, 1, 0] } },
              needsReview: { $sum: { $cond: [{ $eq: ['$verificationStatus', 'needs_review'] }, 1, 0] } },
            },
          },
        ]),
        filters.role === 'student' && filters.userId
          ? AttendanceRecordModel.find({
              studentId: filters.userId,
              sessionId: { $in: docIds },
            })
              .select('sessionId status markedAt verificationStatus qrVerification faceVerification distanceFromClassroom')
              .lean()
          : Promise.resolve([]),
      ])

      const statsMap = new Map<string, any>(
        statsAgg.map((st: any) => [
          String(st._id),
          {
            total: st.total || 0,
            present: st.present || 0,
            late: st.late || 0,
            absent: st.absent || 0,
            excused: st.excused || 0,
            rejected: st.rejected || 0,
            suspicious: st.suspicious || 0,
            needsReview: st.needsReview || 0,
          },
        ])
      )
      const myRecMap = new Map<string, any>(
        studentRecs.map((r: any) => [refId(r.sessionId), r])
      )

      const emptyStats = {
        total: 0,
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        rejected: 0,
        suspicious: 0,
        needsReview: 0,
      }

      return docs.map((d) => ({
        ...d,
        stats: statsMap.get(refId(d)) || { ...emptyStats },
        ...(filters.role === 'student' ? { myRecord: myRecMap.get(refId(d)) || null } : {}),
      }))
    } else {
      const statusSet = filters.status
        ? new Set(filters.status.split(',').map((s) => s.trim()).filter(Boolean))
        : null
      const filtered = memStore.sessions
        .filter((s) => (!statusSet || statusSet.has(s.status)))
        .filter((s) => (!filters.facultyId || refId(s.facultyId) === filters.facultyId))
        .filter((s) => (!filters.subjectId || refId(s.subjectId) === filters.subjectId))
        .filter((s) => (!filters.classroomId || refId(s.classroomId) === filters.classroomId))
        .filter((s) => (!filters.programId || refId(s.programId) === filters.programId))
        .filter((s) => (!filters.section || s.section.toUpperCase() === filters.section.toUpperCase()))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

      sessions = await this._hydrateSessions(filtered)
    }

    // Scope student view strictly to their enrolled program/semester/section
    if (filters.role === 'student' && filters.userId) {
      const enrollments = await academicService.listEnrollments({ student: filters.userId, status: 'active' })
      sessions = sessions.filter((s) =>
        enrollments.some(
          (e) =>
            refId(e.program) === refId(s.programId) &&
            refId(e.semester) === refId(s.semesterId) &&
            e.section.toUpperCase() === s.section.toUpperCase()
        )
      )
      // Check if student already submitted attendance for each session
      const myRecs = await this.getStudentRawRecords(filters.userId)
      const recMap = new Map(myRecs.map((r) => [refId(r.sessionId), r]))
      sessions = sessions.map((s) => ({
        ...s,
        myRecord: recMap.get(refId(s)) || null,
      }))
    }

    return sessions
  },

  async getSessionById(id: string) {
    if (isDbConnected()) {
      const doc = await AttendanceSessionModel.findById(id)
        .populate('subjectId', 'name code credits subjectType')
        .populate('facultyId', 'name email erpId department')
        .populate('classroomId', 'roomNumber building floor locationName capacity geofenceRadius latitude longitude')
        .populate('programId', 'name code department')
        .populate('semesterId', 'name semesterNumber')
        .lean()
      if (!doc) return null
      const recs = await AttendanceRecordModel.find({ sessionId: id }).lean()
      return { ...doc, stats: this._computeStats(recs) }
    }

    const found = memStore.sessions.find((s) => refId(s) === id)
    if (!found) return null
    const hydrated = await this._hydrateSessions([found])
    return hydrated[0]
  },

  async _assertSessionOwnerOrAdmin(sessionId: string, actor: { userId: string; role: string }) {
    const session = await this._getRawSession(sessionId)
    if (!session) throw new AppValidationError('Attendance session not found.', 404)
    if (actor.role !== 'admin' && refId(session.facultyId) !== actor.userId) {
      throw new AppValidationError('Forbidden: You are not authorized to control this session.', 403)
    }
    return session
  },

  async startSession(sessionId: string, actor: { userId: string; role: string }) {
    const session = await this._assertSessionOwnerOrAdmin(sessionId, actor)
    if (session.status !== 'scheduled' && session.status !== 'paused') {
      throw new AppValidationError(`Cannot start session from "${session.status}" state.`, 400)
    }

    const now = new Date()
    if (isDbConnected()) {
      await AttendanceSessionModel.findByIdAndUpdate(sessionId, {
        $set: { status: 'active', startedAt: session.startedAt || now },
      })
    } else {
      const idx = memStore.sessions.findIndex((s) => refId(s) === sessionId)
      memStore.sessions[idx] = {
        ...memStore.sessions[idx],
        status: 'active',
        startedAt: memStore.sessions[idx].startedAt || now,
        updatedAt: now,
      }
    }

    if (session.qrEnabled) {
      await this.rotateQRToken(sessionId, actor)
    }

    await this.recordAudit({
      actorId: actor.userId,
      sessionId,
      action: 'SESSION_STARTED',
      oldValue: { status: session.status },
      newValue: { status: 'active' },
      reason: 'Faculty opened attendance window',
    })

    emitSessionLifecycle(sessionId, 'session:started', {
      sessionId,
      status: 'active',
      section: session.section,
      programId: refId(session.programId),
      semesterId: refId(session.semesterId),
    })
    const fullStarted = await this.getSessionById(sessionId)
    fireAttendanceEvent({
      type: 'SESSION_STARTED',
      sessionId,
      sessionCode: fullStarted?.sessionCode,
      subjectCode: fullStarted?.subjectId?.code,
      subjectName: fullStarted?.subjectId?.name,
      programId: refId(session.programId),
      semesterId: refId(session.semesterId),
      section: session.section,
    })
    return fullStarted
  },

  async pauseSession(sessionId: string, actor: { userId: string; role: string }) {
    const session = await this._assertSessionOwnerOrAdmin(sessionId, actor)
    if (session.status !== 'active') {
      throw new AppValidationError('Only an active session can be paused.', 400)
    }

    if (isDbConnected()) {
      await AttendanceSessionModel.findByIdAndUpdate(sessionId, { $set: { status: 'paused' } })
    } else {
      const idx = memStore.sessions.findIndex((s) => refId(s) === sessionId)
      memStore.sessions[idx] = { ...memStore.sessions[idx], status: 'paused', updatedAt: new Date() }
    }

    await this.invalidateSessionQRTokens(sessionId)
    await this.recordAudit({
      actorId: actor.userId,
      sessionId,
      action: 'SESSION_PAUSED',
      oldValue: { status: 'active' },
      newValue: { status: 'paused' },
      reason: 'Attendance temporarily paused by faculty',
    })

    emitSessionLifecycle(sessionId, 'session:paused', { sessionId, status: 'paused' })
    fireAttendanceEvent({ type: 'SESSION_PAUSED', sessionId })
    return await this.getSessionById(sessionId)
  },

  async resumeSession(sessionId: string, actor: { userId: string; role: string }) {
    const session = await this._assertSessionOwnerOrAdmin(sessionId, actor)
    if (session.status !== 'paused') {
      throw new AppValidationError('Only a paused session can be resumed.', 400)
    }

    if (isDbConnected()) {
      await AttendanceSessionModel.findByIdAndUpdate(sessionId, { $set: { status: 'active' } })
    } else {
      const idx = memStore.sessions.findIndex((s) => refId(s) === sessionId)
      memStore.sessions[idx] = { ...memStore.sessions[idx], status: 'active', updatedAt: new Date() }
    }

    if (session.qrEnabled) {
      await this.rotateQRToken(sessionId, actor)
    }

    await this.recordAudit({
      actorId: actor.userId,
      sessionId,
      action: 'SESSION_RESUMED',
      oldValue: { status: 'paused' },
      newValue: { status: 'active' },
      reason: 'Attendance resumed by faculty',
    })

    emitSessionLifecycle(sessionId, 'session:resumed', { sessionId, status: 'active' })
    fireAttendanceEvent({ type: 'SESSION_RESUMED', sessionId })
    return await this.getSessionById(sessionId)
  },

  async endSession(sessionId: string, actor: { userId: string; role: string }, markUnmarkedAbsent = true) {
    const session = await this._assertSessionOwnerOrAdmin(sessionId, actor)
    if (session.status === 'completed' || session.status === 'cancelled') {
      throw new AppValidationError(`Session is already ${session.status}.`, 400)
    }

    const now = new Date()
    if (isDbConnected()) {
      await AttendanceSessionModel.findByIdAndUpdate(sessionId, {
        $set: { status: 'completed', endedAt: now },
      })
    } else {
      const idx = memStore.sessions.findIndex((s) => refId(s) === sessionId)
      memStore.sessions[idx] = { ...memStore.sessions[idx], status: 'completed', endedAt: now, updatedAt: now }
    }

    await this.invalidateSessionQRTokens(sessionId)

    // Policy: mark unmarked enrolled students in section as absent when session completes
    if (markUnmarkedAbsent) {
      const enrollments = await academicService.listEnrollments({
        program: refId(session.programId),
        semester: refId(session.semesterId),
        section: session.section,
        status: 'active',
      })
      const existingRecords = await this.getSessionRecordsRaw(sessionId)
      const markedSet = new Set(existingRecords.map((r) => refId(r.studentId)))
      const absentTargets = enrollments.filter((e) => !markedSet.has(refId(e.student)))

      if (absentTargets.length > 0) {
        const absentDocs = absentTargets.map((enr) => ({
          studentId: refId(enr.student),
          sessionId,
          subjectId: refId(session.subjectId),
          facultyId: refId(session.facultyId),
          status: 'absent' as AttendanceStatus,
          markedAt: now,
          qrVerification: { verified: false },
          verificationStatus: 'normal' as VerificationStatus,
          riskScore: 0,
          riskFlags: [] as string[],
          correctionHistory: [],
        }))

        if (isDbConnected()) {
          try {
            await AttendanceRecordModel.insertMany(absentDocs, { ordered: false })
          } catch (err: any) {
            // Ignore duplicate key (11000) if a student checked in concurrently
            const hasNonDuplicate =
              err?.code !== 11000 &&
              (!Array.isArray(err?.writeErrors) || err.writeErrors.some((w: any) => w?.code !== 11000))
            if (hasNonDuplicate) throw err
          }
        } else {
          for (const d of absentDocs) {
            const id = genId('rec')
            memStore.records.unshift({ _id: id, id, ...d, createdAt: now, updatedAt: now })
          }
        }
      }
    }

    await this.recordAudit({
      actorId: actor.userId,
      sessionId,
      action: 'SESSION_ENDED',
      oldValue: { status: session.status },
      newValue: { status: 'completed', endedAt: now },
      reason: 'Attendance session ended and QR tokens invalidated',
    })

    const completedSession = await this.getSessionById(sessionId)
    const finalStats = completedSession?.stats
    emitSessionLifecycle(sessionId, 'session:closed', {
      sessionId,
      status: 'completed',
      stats: finalStats,
    })
    emitRoom(`session:${sessionId}:staff`, 'session:closed', { sessionId, status: 'completed', stats: finalStats })
    fireAttendanceEvent({ type: 'SESSION_ENDED', sessionId })
    return completedSession
  },

  // ─── Dynamic Rotating QR Engine ─────────────────────────────────────────────
  async invalidateSessionQRTokens(sessionId: string) {
    if (isDbConnected()) {
      await QRTokenModel.updateMany({ sessionId, status: 'active' }, { $set: { status: 'invalidated' } })
    } else {
      memStore.qrTokens.forEach((t) => {
        if (refId(t.sessionId) === sessionId && t.status === 'active') t.status = 'invalidated'
      })
    }
  },

  async rotateQRToken(sessionId: string, actor: { userId: string; role: string }) {
    const session = await this._assertSessionOwnerOrAdmin(sessionId, actor)
    if (session.status !== 'active') {
      throw new AppValidationError('QR tokens can only be generated for active sessions.', 400)
    }

    await this.invalidateSessionQRTokens(sessionId)

    const rawToken = crypto.randomBytes(32).toString('base64url')
    const tokenHash = sha256(rawToken)
    const intervalSec = Number(session.qrRotationInterval) || 30
    const expiresAt = new Date(Date.now() + intervalSec * 1000)

    let sequence = 1
    if (isDbConnected()) {
      const count = await QRTokenModel.countDocuments({ sessionId })
      sequence = count + 1
      await QRTokenModel.create({
        sessionId,
        tokenHash,
        sequence,
        expiresAt,
        consumedBy: [],
        status: 'active',
      })
    } else {
      sequence = memStore.qrTokens.filter((t) => refId(t.sessionId) === sessionId).length + 1
      memStore.qrTokens.push({
        _id: genId('qr'),
        sessionId,
        tokenHash,
        sequence,
        createdAt: new Date(),
        expiresAt,
        consumedBy: [],
        status: 'active',
      })
    }

    // Opaque payload contains ONLY session ref, sequence, expiry, and random opaque token (NO student/faculty secrets)
    const qrPayload = JSON.stringify({
      v: 3,
      sid: sessionId,
      tok: rawToken,
      seq: sequence,
      exp: expiresAt.getTime(),
    })

    return {
      sessionId,
      token: rawToken,
      qrPayload,
      sequence,
      expiresAt,
      rotationIntervalSeconds: intervalSec,
    }
  },

  async verifyQRSubmission(params: { sessionId?: string; qrInput: string; studentId: string }) {
    const { sessionId, qrInput, studentId } = params
    if (!qrInput || !String(qrInput).trim()) {
      throw new AppValidationError('Scanned QR code payload or token is required.', 400)
    }

    // Extract raw token & embedded sessionId whether caller passed JSON qrPayload, URL query, or raw opaque token string
    let rawToken = String(qrInput).trim()
    let embeddedSid = ''
    try {
      if (rawToken.startsWith('{')) {
        const parsed = JSON.parse(rawToken)
        embeddedSid = parsed.sid ? refId(parsed.sid) : ''
        if (sessionId && embeddedSid && embeddedSid !== refId(sessionId)) {
          await this._flagFailure(refId(sessionId), studentId, 'CROSS_CLASSROOM_QR')
          throw new AppValidationError('This QR code belongs to a different classroom or session.', 400)
        }
        rawToken = String(parsed.tok || '')
      } else if (rawToken.startsWith('http://') || rawToken.startsWith('https://')) {
        const parsedUrl = new URL(rawToken)
        const qrParam = parsedUrl.searchParams.get('qr')
        if (qrParam) {
          const decodedJson = JSON.parse(qrParam)
          embeddedSid = decodedJson.sid ? refId(decodedJson.sid) : ''
          rawToken = String(decodedJson.tok || '')
        } else {
          embeddedSid = parsedUrl.searchParams.get('sid') || ''
          rawToken = parsedUrl.searchParams.get('tok') || ''
        }
        if (sessionId && embeddedSid && embeddedSid !== refId(sessionId)) {
          await this._flagFailure(refId(sessionId), studentId, 'CROSS_CLASSROOM_QR')
          throw new AppValidationError('This QR code belongs to a different classroom or session.', 400)
        }
      }
    } catch (e) {
      if (e instanceof AppValidationError) throw e
      throw new AppValidationError('Malformed QR code payload.', 400)
    }

    if (!rawToken) throw new AppValidationError('Invalid QR token.', 400)

    const tokenHash = sha256(rawToken)
    let tokenDoc: any = null
    if (isDbConnected()) {
      tokenDoc = await QRTokenModel.findOne({ tokenHash }).lean()
    } else {
      tokenDoc = memStore.qrTokens.find((t) => t.tokenHash === tokenHash) || null
    }

    const explicitSid = sessionId ? refId(sessionId) : ''
    const resolvedSessionId = explicitSid || embeddedSid || (tokenDoc ? refId(tokenDoc.sessionId) : '')

    if (!resolvedSessionId) {
      if (tokenDoc === null) {
        throw new AppValidationError('Invalid or unrecognized QR token.', 400)
      }
      throw new AppValidationError('Session ID could not be resolved from QR code.', 400)
    }

    const session = await this._getRawSession(resolvedSessionId)
    if (!session) throw new AppValidationError('Attendance session not found.', 404)
    if (session.status !== 'active') {
      throw new AppValidationError(`Cannot verify QR: session is ${session.status}.`, 400)
    }
    if (!session.qrEnabled) {
      throw new AppValidationError('QR verification is disabled for this session.', 400)
    }

    await this._verifyStudentEligibility(session, studentId)

    // Prevent QR verification if attendance already finalized
    const existingRecord = await this._findStudentSessionRecord(resolvedSessionId, studentId)
    if (existingRecord && existingRecord.status !== 'pending') {
      throw new AppValidationError('Duplicate attendance: you have already marked attendance for this session.', 409, {
        code: 'DUPLICATE_ATTENDANCE',
      })
    }

    if (!tokenDoc) {
      await this._flagFailure(resolvedSessionId, studentId, 'INVALID_QR_TOKEN')
      throw new AppValidationError('Invalid QR token.', 400)
    }
    if (refId(tokenDoc.sessionId) !== resolvedSessionId) {
      await this._flagFailure(resolvedSessionId, studentId, 'QR_WRONG_SESSION')
      throw new AppValidationError('QR code does not match this attendance session.', 400)
    }
    if (tokenDoc.status !== 'active') {
      await this._flagFailure(resolvedSessionId, studentId, 'INVALIDATED_QR_TOKEN')
      throw new AppValidationError('QR code is no longer active (session paused/ended or rotated).', 400)
    }
    if (new Date(tokenDoc.expiresAt).getTime() < Date.now()) {
      await this._flagFailure(resolvedSessionId, studentId, 'EXPIRED_QR_TOKEN')
      throw new AppValidationError('QR code has expired. Please scan the latest rotating QR.', 400)
    }

    // Per-student single-use check (replay detection)
    const alreadyConsumed = (tokenDoc.consumedBy || []).some((id: any) => refId(id) === studentId)
    if (alreadyConsumed) {
      await this._flagFailure(resolvedSessionId, studentId, 'QR_REPLAY_ATTEMPT')
      await this.recordAudit({
        actorId: studentId,
        studentId,
        sessionId: resolvedSessionId,
        action: 'QR_REPLAY_FLAGGED',
        reason: 'Duplicate / replayed QR verification attempt by same student',
      })
      throw new AppValidationError('QR token already consumed for your account (replay blocked).', 409)
    }

    // Atomically mark consumedBy for this student
    if (isDbConnected()) {
      const updated = await QRTokenModel.findOneAndUpdate(
        {
          _id: tokenDoc._id,
          status: 'active',
          expiresAt: { $gte: new Date() },
          consumedBy: { $ne: studentId },
        },
        { $addToSet: { consumedBy: studentId } },
        { new: true }
      )
      if (!updated) {
        await this._flagFailure(resolvedSessionId, studentId, 'QR_REPLAY_ATTEMPT')
        throw new AppValidationError('QR token replay or expiry detected.', 409)
      }
    } else {
      tokenDoc.consumedBy.push(studentId)
    }

    // Issue single-use opaque verification pass for final /mark submission
    const passToken = crypto.randomBytes(24).toString('base64url')
    const passHash = sha256(passToken)
    const passExpiry = new Date(Date.now() + 5 * 60000)
    memStore.qrPasses.set(passHash, {
      passHash,
      sessionId: resolvedSessionId,
      studentId,
      tokenHash,
      expiresAt: passExpiry,
      consumed: false,
    })

    const sessionDetails = await this.getSessionById(resolvedSessionId)

    return {
      verified: true,
      sessionId: resolvedSessionId,
      session: sessionDetails,
      qrPassToken: passToken,
      expiresAt: passExpiry,
      sequence: tokenDoc.sequence,
    }
  },

  // ─── GPS Geofencing & Distance Calculation ──────────────────────────────────
  async verifyStudentLocation(params: { sessionId: string; studentId: string; location: LocationInput }) {
    const { sessionId, studentId, location } = params
    const session = await this._getRawSession(sessionId)
    if (!session) throw new AppValidationError('Attendance session not found.', 404)
    if (session.status !== 'active') {
      throw new AppValidationError(`Cannot verify location: session is ${session.status}.`, 400)
    }

    await this._verifyStudentEligibility(session, studentId)
    const classroom = await academicService.getClassroomById(refId(session.classroomId))
    if (!classroom) throw new AppValidationError('Classroom configuration not found.', 404)

    const evalResult = await this._validateGeofence(session, classroom, studentId, location)
    return evalResult
  },

  async _validateGeofence(session: any, classroom: any, studentId: string, loc: LocationInput) {
    const { latitude, longitude, accuracy, timestamp } = loc || {}

    if (latitude === undefined || longitude === undefined || typeof latitude !== 'number' || typeof longitude !== 'number' || Number.isNaN(latitude) || Number.isNaN(longitude)) {
      await this._flagFailure(refId(session), studentId, 'MISSING_COORDINATES')
      throw new AppValidationError('Device GPS coordinates (latitude and longitude) are required.', 400)
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 || (latitude === 0 && longitude === 0)) {
      await this._flagFailure(refId(session), studentId, 'INVALID_COORDINATES')
      throw new AppValidationError('Invalid GPS coordinate values supplied.', 400)
    }

    const maxAcc = Number(session.maxGpsAccuracyMeters) || 100
    if (accuracy === undefined || typeof accuracy !== 'number' || Number.isNaN(accuracy) || accuracy <= 0) {
      await this._flagFailure(refId(session), studentId, 'MISSING_GPS_ACCURACY')
      throw new AppValidationError('GPS location accuracy (in metres) is required.', 400)
    }
    if (accuracy > maxAcc) {
      await this._flagFailure(refId(session), studentId, 'POOR_GPS_ACCURACY')
      await this.recordAudit({
        actorId: studentId,
        studentId,
        sessionId: refId(session),
        action: 'ATTENDANCE_REJECTED',
        reason: `Poor GPS accuracy: ${Math.round(accuracy)}m exceeds ${maxAcc}m threshold`,
      })
      throw new AppValidationError(
        `GPS signal accuracy is too weak (±${Math.round(accuracy)}m reported, limit is ±${maxAcc}m). ` +
        `Laptops and desktops use Wi-Fi/IP location which is often imprecise — ` +
        `try on your mobile phone with GPS enabled, move closer to a window, or ask your faculty to use QR-only mode.`,
        400,
        { code: 'POOR_GPS_ACCURACY', accuracy: Math.round(accuracy), maxAllowedAccuracy: maxAcc }
      )
    }

    // Location timestamp freshness check
    if (timestamp === undefined || timestamp === null) {
      await this._flagFailure(refId(session), studentId, 'MISSING_LOCATION_TIMESTAMP')
      throw new AppValidationError('Location timestamp is required for freshness verification.', 400)
    }
    const tsMs = typeof timestamp === 'number' ? timestamp : new Date(timestamp).getTime()
    if (Number.isNaN(tsMs)) {
      throw new AppValidationError('Invalid location timestamp.', 400)
    }
    const ageMs = Date.now() - tsMs
    const maxAge = Number(session.maxLocationAgeMs) || 120000
    if (ageMs > maxAge || ageMs < -30000) {
      await this._flagFailure(refId(session), studentId, 'STALE_LOCATION')
      await this.recordAudit({
        actorId: studentId,
        studentId,
        sessionId: refId(session),
        action: 'ATTENDANCE_REJECTED',
        reason: `Stale or invalid location timestamp (age ${Math.round(ageMs / 1000)}s)`,
      })
      throw new AppValidationError(
        'Location reading is stale or expired. Please refresh GPS before submitting.',
        400,
        { code: 'STALE_LOCATION' }
      )
    }

    const roomLat = session.sessionLatitude !== undefined && session.sessionLatitude !== null
      ? Number(session.sessionLatitude)
      : Number(classroom.latitude)
    const roomLng = session.sessionLongitude !== undefined && session.sessionLongitude !== null
      ? Number(session.sessionLongitude)
      : Number(classroom.longitude)
    if (Number.isNaN(roomLat) || Number.isNaN(roomLng)) {
      throw new AppValidationError('Classroom GPS coordinates are unavailable.', 500)
    }

    const allowedRadius = Math.min(40, Number(session.geofenceRadius) || Number(classroom.geofenceRadius) || 40)
    const serverDistance = Math.round(haversineDistance(latitude, longitude, roomLat, roomLng))

    if (serverDistance > allowedRadius) {
      await this._flagFailure(refId(session), studentId, 'OUTSIDE_GEOFENCE')
      await this.recordAudit({
        actorId: studentId,
        studentId,
        sessionId: refId(session),
        action: 'ATTENDANCE_REJECTED',
        reason: `Outside geofence (${serverDistance}m > ${allowedRadius}m)`,
      })
      throw new AppValidationError(
        `Outside classroom geofence: server measured ${serverDistance}m from Room ${classroom.roomNumber} (allowed: ${allowedRadius}m).`,
        403,
        {
          code: 'OUTSIDE_GEOFENCE',
          insideGeofence: false,
          distanceMeters: serverDistance,
          allowedRadius,
        }
      )
    }

    return {
      insideGeofence: true,
      distanceMeters: serverDistance,
      allowedRadius,
      gpsAccuracy: Math.round(accuracy),
      locationTimestamp: new Date(tsMs),
      moderateDrift: accuracy > maxAcc * 0.6,
    }
  },

  // ─── Centralized Attendance Marking Pipeline (Section 6) ────────────────────
  async markAttendance(params: {
    sessionId: string
    studentId: string
    qrToken?: string
    qrPassToken?: string
    facePassToken?: string
    location?: LocationInput
    deviceFingerprint?: string
  }) {
    const { sessionId, studentId, qrToken, qrPassToken, facePassToken, location, deviceFingerprint = '' } = params
    if (!sessionId) throw new AppValidationError('sessionId is required.', 400)

    return await withLock(`${sessionId}:${studentId}`, async () => {
      // 1 & 2. Authenticate student & verify active account status
      const student = await userService.findById(studentId)
      if (!student) throw new AppValidationError('Student account not found.', 404)
      if (student.status !== 'active') {
        throw new AppValidationError('Student account is inactive or suspended.', 403)
      }

      // 5. Validate attendance session & active state
      const session = await this._getRawSession(sessionId)
      if (!session) throw new AppValidationError('Attendance session not found.', 404)
      if (session.status !== 'active') {
        throw new AppValidationError(`Attendance cannot be marked because session is ${session.status}.`, 400, {
          code: session.status === 'completed' ? 'SESSION_EXPIRED' : 'SESSION_NOT_ACTIVE',
        })
      }

      // 3 & 4. Validate student enrollment for subject's program, semester, section
      await this._verifyStudentEligibility(session, studentId)

      // 12. Early Duplicate check before consuming tokens
      const existing = await this._findStudentSessionRecord(sessionId, studentId)
      if (existing && existing.status !== 'pending') {
        await this._flagFailure(sessionId, studentId, 'DUPLICATE_SUBMISSION')
        throw new AppValidationError('Duplicate attendance: you have already recorded attendance for this session.', 409, {
          code: 'DUPLICATE_ATTENDANCE',
        })
      }

      // 6. Check time window -> Present vs Late vs Rejected
      const now = Date.now()
      const startMs = new Date(session.startTime).getTime()
      const endMs = new Date(session.endTime).getTime()
      const lateEndMs = new Date(session.lateWindowEnd).getTime()

      if (now < startMs) {
        throw new AppValidationError('Session attendance window has not started yet.', 400)
      }
      if (now > lateEndMs) {
        await this.recordAudit({
          actorId: studentId,
          studentId,
          sessionId,
          action: 'ATTENDANCE_REJECTED',
          reason: 'Submission received outside allowed attendance and late window',
        })
        throw new AppValidationError('Attendance window and late window have expired.', 400, {
          code: 'SESSION_EXPIRED',
        })
      }
      const determinedStatus: AttendanceStatus = now <= endMs ? 'present' : 'late'

      // 9, 10, 11. Server-side GPS geofence calculation BEFORE consuming single-use QR pass
      let geoResult: any = null
      if (session.geofenceEnabled) {
        const classroom = await academicService.getClassroomById(refId(session.classroomId))
        if (!classroom) throw new AppValidationError('Classroom not found.', 404)
        geoResult = await this._validateGeofence(session, classroom, studentId, location || {})
      }

      // 7 & 8. Validate QR Pass OR Raw QR Token atomically
      let verifiedTokenHash = ''
      let matchedPass: QRPassEntry | null = null
      if (session.qrEnabled) {
        if (qrPassToken) {
          const pHash = sha256(qrPassToken)
          const pass = memStore.qrPasses.get(pHash)
          if (!pass || pass.sessionId !== sessionId || pass.studentId !== studentId) {
            await this._flagFailure(sessionId, studentId, 'INVALID_QR_PASS')
            throw new AppValidationError('Invalid QR verification pass.', 400)
          }
          if (pass.consumed) {
            await this._flagFailure(sessionId, studentId, 'QR_REPLAY_ATTEMPT')
            throw new AppValidationError('QR verification pass already used (replay blocked).', 409)
          }
          if (pass.expiresAt.getTime() < Date.now()) {
            throw new AppValidationError('QR verification pass expired. Please re-scan the classroom QR.', 400)
          }
          matchedPass = pass
          verifiedTokenHash = pass.tokenHash
        } else if (qrToken) {
          const qrRes = await this.verifyQRSubmission({ sessionId, qrInput: qrToken, studentId })
          const pHash = sha256(qrRes.qrPassToken)
          matchedPass = memStore.qrPasses.get(pHash) || null
          verifiedTokenHash = matchedPass?.tokenHash || sha256(qrToken)
        } else {
          throw new AppValidationError('Dynamic QR verification is required for this session.', 400)
        }
      }

      // 8b. Validate Live Face Verification Pass (mandatory if enabled on session, optional audit signal otherwise)
      let matchedFacePass: FacePassEntry | null = null
      if (facePassToken) {
        const fpHash = sha256(facePassToken)
        const fPass = memStore.facePasses.get(fpHash)
        if (!fPass || fPass.studentId !== studentId || (fPass.sessionId && fPass.sessionId !== sessionId)) {
          await this._flagFailure(sessionId, studentId, 'INVALID_FACE_PASS')
          throw new AppValidationError('Invalid face verification pass.', 400, { code: 'INVALID_FACE_PASS' })
        }
        if (fPass.consumed) {
          await this._flagFailure(sessionId, studentId, 'FACE_PASS_REPLAY')
          throw new AppValidationError('Face verification pass already used. Please capture a fresh check.', 409)
        }
        if (fPass.expiresAt.getTime() < Date.now()) {
          throw new AppValidationError('Face verification pass expired. Please re-verify your face.', 400, {
            code: 'FACE_PASS_EXPIRED',
          })
        }
        matchedFacePass = fPass
      } else if (session.faceVerificationEnabled) {
        await this._flagFailure(sessionId, studentId, 'FACE_VERIFICATION_MISSING')
        throw new AppValidationError('Live face verification is required before marking attendance.', 400, {
          code: 'FACE_VERIFICATION_REQUIRED',
        })
      }

      // 7b. Risk Scoring & Anti-Proxy Rules (Section 7)
      const riskEval = await this._evaluateRisk({
        sessionId,
        studentId,
        location,
        geoResult,
        deviceFingerprint,
      })

      // 13 & 14. Save attendance record with unique duplicate protection
      const recordData = {
        studentId,
        sessionId,
        subjectId: refId(session.subjectId),
        facultyId: refId(session.facultyId),
        status: determinedStatus,
        markedAt: new Date(now),
        location: geoResult
          ? {
              lat: location!.latitude!,
              lng: location!.longitude!,
              timestamp: geoResult.locationTimestamp,
            }
          : null,
        distanceFromClassroom: geoResult ? geoResult.distanceMeters : null,
        gpsAccuracy: geoResult ? geoResult.gpsAccuracy : null,
        qrVerification: {
          verified: session.qrEnabled ? true : false,
          tokenHash: verifiedTokenHash,
          verifiedAt: new Date(now),
        },
        faceVerification: {
          verified: Boolean(matchedFacePass),
          confidenceScore: matchedFacePass ? matchedFacePass.confidenceScore : null,
          method: matchedFacePass ? matchedFacePass.method : 'none',
          verifiedAt: matchedFacePass ? new Date(now) : null,
        },
        verificationStatus: riskEval.verificationStatus,
        riskScore: riskEval.riskScore,
        riskFlags: riskEval.riskFlags,
        deviceFingerprint,
        correctionHistory: [],
      }

      const saved = await this._insertRecordSafe(recordData)

      // Consume pass strictly after AttendanceRecord persists cleanly
      if (matchedPass) {
        matchedPass.consumed = true
      }
      if (matchedFacePass) {
        matchedFacePass.consumed = true
      }

      await this.recordAudit({
        actorId: studentId,
        studentId,
        sessionId,
        action: riskEval.verificationStatus === 'suspicious' ? 'SUSPICIOUS_ATTEMPT' : 'ATTENDANCE_MARKED',
        newValue: {
          status: determinedStatus,
          distanceMeters: geoResult?.distanceMeters ?? null,
          verificationStatus: riskEval.verificationStatus,
        },
        reason: riskEval.riskFlags.length > 0 ? riskEval.riskFlags.join(', ') : 'Verified classroom submission',
      })

      // 15. Emit privacy-safe Socket.IO updates (coordinates never broadcast publicly)
      const refreshedSession = await this.getSessionById(sessionId)
      const staffEvent = {
        sessionId,
        record: {
          _id: refId(saved),
          studentId: { _id: studentId, name: student.name, erpId: student.erpId },
          status: determinedStatus,
          markedAt: saved.markedAt,
          distanceFromClassroom: saved.distanceFromClassroom,
          gpsAccuracy: saved.gpsAccuracy,
          faceVerification: saved.faceVerification,
          verificationStatus: saved.verificationStatus,
          riskFlags: saved.riskFlags,
        },
        stats: refreshedSession?.stats,
      }
      emitRoom(`session:${sessionId}:staff`, 'attendance:marked', staffEvent)
      emitRoom(`session:${sessionId}`, 'session:stats', { sessionId, stats: refreshedSession?.stats })

      fireAttendanceEvent({
        type: 'ATTENDANCE_MARKED',
        studentId,
        facultyId: refId(session.facultyId),
        sessionId,
        sessionCode: session.sessionCode,
        subjectName: refreshedSession?.subjectId?.name,
        status: determinedStatus,
        verificationStatus: saved.verificationStatus,
        riskFlags: saved.riskFlags,
      })

      // 16. Confirmation
      return {
        message:
          determinedStatus === 'late'
            ? 'Attendance confirmed (marked as Late within grace window).'
            : 'Attendance verified and confirmed (Present).',
        record: saved,
        distanceMeters: geoResult?.distanceMeters ?? null,
        allowedRadius: geoResult?.allowedRadius ?? null,
        verificationStatus: saved.verificationStatus,
      }
    })
  },

  async _verifyStudentEligibility(session: any, studentId: string) {
    const user = await userService.findById(studentId)
    if (!user || user.role !== 'student') {
      throw new AppValidationError('Student profile not found.', 404)
    }
    if (user.status !== 'active') {
      throw new AppValidationError('Student account is not active.', 403)
    }

    const enrollments = await academicService.listEnrollments({
      student: studentId,
      program: refId(session.programId),
      semester: refId(session.semesterId),
      section: session.section,
      status: 'active',
    })
    if (enrollments.length === 0) {
      throw new AppValidationError(
        `Student is not actively enrolled in section ${session.section} for this course.`,
        403,
        { code: 'NOT_ENROLLED' }
      )
    }
  },

  async _flagFailure(sessionId: string, studentId: string, flag: string) {
    const key = `${sessionId}:${studentId}`
    memStore.failedAttempts.set(key, (memStore.failedAttempts.get(key) || 0) + 1)
    await this.recordAudit({
      actorId: studentId,
      studentId,
      sessionId,
      action: 'VERIFICATION_FAILED',
      newValue: flag,
      reason: `Verification failure signal: ${flag}`,
    })
    const sess = await this._getRawSession(sessionId)
    fireAttendanceEvent({
      type: 'VERIFICATION_FAILED',
      studentId,
      facultyId: sess ? refId(sess.facultyId) : null,
      sessionId,
      sessionCode: sess?.sessionCode,
      flag,
    })
  },

  async _evaluateRisk(params: {
    sessionId: string
    studentId: string
    location?: LocationInput
    geoResult: any
    deviceFingerprint: string
  }): Promise<{ verificationStatus: VerificationStatus; riskScore: number; riskFlags: string[] }> {
    let riskScore = 0
    const riskFlags: string[] = []

    if (params.geoResult?.moderateDrift) {
      riskScore += 20
      riskFlags.push('MODERATE_GPS_ACCURACY')
    }

    const prevFailures = memStore.failedAttempts.get(`${params.sessionId}:${params.studentId}`) || 0
    if (prevFailures >= 3) {
      riskScore += 30
      riskFlags.push('MULTIPLE_FAILED_ATTEMPTS')
    } else if (prevFailures > 0) {
      riskScore += prevFailures * 10
      riskFlags.push('PRIOR_VERIFICATION_FAILURES')
    }

    // Shared device check inside same session
    if (params.deviceFingerprint) {
      const sessionRecords = await this.getSessionRecordsRaw(params.sessionId)
      const sharedDevice = sessionRecords.some(
        (r) =>
          r.deviceFingerprint &&
          r.deviceFingerprint === params.deviceFingerprint &&
          refId(r.studentId) !== params.studentId
      )
      if (sharedDevice) {
        riskScore += 55
        riskFlags.push('SHARED_DEVICE_DETECTED')
      }
    }

    // Impossible travel check against student's most recent check-in in last 5 minutes
    if (params.location?.latitude !== undefined && params.location?.longitude !== undefined) {
      const studentRecords = await this.getStudentRawRecords(params.studentId)
      const recentWithLoc = studentRecords
        .filter((r) => r.location?.lat !== undefined && refId(r.sessionId) !== params.sessionId)
        .sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime())[0]

      if (recentWithLoc) {
        const dtSec = Math.abs(Date.now() - new Date(recentWithLoc.markedAt).getTime()) / 1000
        if (dtSec > 0 && dtSec < 300) {
          const jumpDist = haversineDistance(
            params.location.latitude,
            params.location.longitude,
            recentWithLoc.location.lat,
            recentWithLoc.location.lng
          )
          const speedMps = jumpDist / dtSec
          if (jumpDist > 2000 && speedMps > 40) {
            riskScore += 60
            riskFlags.push('IMPOSSIBLE_LOCATION_JUMP')
          }
        }
      }
    }

    riskScore = Math.min(100, riskScore)
    const verificationStatus: VerificationStatus =
      riskScore >= 50 ? 'suspicious' : riskScore >= 25 ? 'needs_review' : 'normal'

    return { verificationStatus, riskScore, riskFlags }
  },

  async _insertRecordSafe(recordData: any) {
    if (isDbConnected()) {
      try {
        const doc = await AttendanceRecordModel.create(recordData)
        return doc.toJSON()
      } catch (err: any) {
        if (err?.code === 11000) {
          throw new AppValidationError('Duplicate attendance: student already has a record for this session.', 409)
        }
        throw err
      }
    }

    const dup = memStore.records.find(
      (r) => refId(r.sessionId) === refId(recordData.sessionId) && refId(r.studentId) === refId(recordData.studentId)
    )
    if (dup) {
      throw new AppValidationError('Duplicate attendance: student already has a record for this session.', 409)
    }
    const id = genId('rec')
    const newRec = { _id: id, id, ...recordData, createdAt: new Date(), updatedAt: new Date() }
    memStore.records.unshift(newRec)
    return newRec
  },

  async _findStudentSessionRecord(sessionId: string, studentId: string) {
    if (isDbConnected()) {
      return await AttendanceRecordModel.findOne({ sessionId, studentId }).lean()
    }
    return memStore.records.find((r) => refId(r.sessionId) === sessionId && refId(r.studentId) === studentId) || null
  },

  async getSessionRecordsRaw(sessionId: string) {
    if (isDbConnected()) return await AttendanceRecordModel.find({ sessionId }).lean()
    return memStore.records.filter((r) => refId(r.sessionId) === sessionId)
  },

  async getStudentRawRecords(studentId: string) {
    if (isDbConnected()) return await AttendanceRecordModel.find({ studentId }).lean()
    return memStore.records.filter((r) => refId(r.studentId) === studentId)
  },

  // ─── Faculty Records, Manual Mark & Correction Audit ────────────────────────
  async getSessionRecords(sessionId: string, actor: { userId: string; role: string }) {
    const session = await this._assertSessionOwnerOrAdmin(sessionId, actor)

    let records: any[] = []
    if (isDbConnected()) {
      records = await AttendanceRecordModel.find({ sessionId })
        .populate('studentId', 'name email erpId department semester')
        .sort({ markedAt: -1 })
        .lean()
    } else {
      const users = await userService.getAllUsersRaw()
      const userMap = new Map(users.map((u) => [refId(u), u]))
      records = memStore.records
        .filter((r) => refId(r.sessionId) === sessionId)
        .map((r) => ({ ...r, studentId: userMap.get(refId(r.studentId)) || r.studentId }))
        .sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime())
    }

    // Also include enrolled students who have not yet submitted so faculty sees full roster
    const enrollments = await academicService.listEnrollments({
      program: refId(session.programId),
      semester: refId(session.semesterId),
      section: session.section,
      status: 'active',
    })

    // Privacy check: strip raw student lat/lng from non-admin if desired, or keep server distance + accuracy cleanly
    return {
      records: records.map((r) => ({
        ...r,
        location: undefined, // Minimize student coordinates exposure per Section 14
      })),
      enrolledRoster: enrollments.map((e) => e.student),
    }
  },

  async manualMarkAttendance(params: {
    sessionId: string
    studentId: string
    status: AttendanceStatus
    reason: string
    actor: { userId: string; role: string }
  }) {
    const { sessionId, studentId, status, reason, actor } = params
    if (!sessionId || !studentId || !status) {
      throw new AppValidationError('sessionId, studentId and status are required.', 400)
    }
    if (!reason || !reason.trim()) {
      throw new AppValidationError('A documented reason is required for manual attendance entry.', 400)
    }

    const session = await this._assertSessionOwnerOrAdmin(sessionId, actor)
    await this._verifyStudentEligibility(session, studentId)

    return await withLock(`${sessionId}:${studentId}`, async () => {
      const existing = await this._findStudentSessionRecord(sessionId, studentId)
      if (existing) {
        return await this.correctAttendanceRecord({
          recordId: refId(existing),
          newStatus: status,
          reason,
          actor,
        })
      }

      const created = await this._insertRecordSafe({
        studentId,
        sessionId,
        subjectId: refId(session.subjectId),
        facultyId: refId(session.facultyId),
        status,
        markedAt: new Date(),
        qrVerification: { verified: false },
        verificationStatus: 'normal',
        riskScore: 0,
        riskFlags: ['MANUAL_MARK'],
        correctionHistory: [
          {
            facultyId: actor.userId,
            oldStatus: 'pending',
            newStatus: status,
            reason: reason.trim(),
            correctedAt: new Date(),
          },
        ],
      })

      await this.recordAudit({
        actorId: actor.userId,
        studentId,
        sessionId,
        action: 'MANUAL_MARK',
        oldValue: 'unmarked',
        newValue: status,
        reason: reason.trim(),
      })

      const stu = await userService.findById(studentId)
      const refreshed = await this.getSessionById(sessionId)
      emitRoom(`session:${sessionId}:staff`, 'attendance:marked', {
        sessionId,
        record: { ...created, studentId: stu ? { _id: studentId, name: stu.name, erpId: stu.erpId } : studentId },
        stats: refreshed?.stats,
      })

      return created
    })
  },

  async correctAttendanceRecord(params: {
    recordId: string
    newStatus: AttendanceStatus
    reason: string
    actor: { userId: string; role: string }
  }) {
    const { recordId, newStatus, reason, actor } = params
    if (!reason || !reason.trim()) {
      throw new AppValidationError('Correction reason is mandatory for audit compliance.', 400)
    }

    let record: any = null
    if (isDbConnected()) record = await AttendanceRecordModel.findById(recordId).lean()
    else record = memStore.records.find((r) => refId(r) === recordId) || null

    if (!record) throw new AppValidationError('Attendance record not found.', 404)

    await this._assertSessionOwnerOrAdmin(refId(record.sessionId), actor)

    const oldStatus = record.status
    const correctionEntry = {
      facultyId: actor.userId,
      oldStatus,
      newStatus,
      reason: reason.trim(),
      correctedAt: new Date(),
    }

    let updated: any
    if (isDbConnected()) {
      updated = await AttendanceRecordModel.findByIdAndUpdate(
        recordId,
        {
          $set: { status: newStatus },
          $push: { correctionHistory: correctionEntry },
        },
        { new: true }
      )
        .populate('studentId', 'name email erpId')
        .lean()
    } else {
      const idx = memStore.records.findIndex((r) => refId(r) === recordId)
      memStore.records[idx] = {
        ...memStore.records[idx],
        status: newStatus,
        correctionHistory: [...(memStore.records[idx].correctionHistory || []), correctionEntry],
        updatedAt: new Date(),
      }
      updated = memStore.records[idx]
    }

    await this.recordAudit({
      actorId: actor.userId,
      studentId: refId(record.studentId),
      sessionId: refId(record.sessionId),
      action: 'STATUS_CORRECTION',
      oldValue: oldStatus,
      newValue: newStatus,
      reason: reason.trim(),
    })

    const sid = refId(record.sessionId)
    const refreshed = await this.getSessionById(sid)
    emitRoom(`session:${sid}:staff`, 'attendance:corrected', {
      sessionId: sid,
      recordId,
      newStatus,
      stats: refreshed?.stats,
    })

    fireAttendanceEvent({
      type: 'CORRECTION_APPLIED',
      recordId,
      studentId: refId(record.studentId),
      sessionId: sid,
      oldStatus,
      newStatus,
      reason: reason.trim(),
    })

    return updated
  },

  // ─── History & Summaries (Student, Faculty, Admin) ──────────────────────────
  async getStudentHistory(studentId: string, filters: { subjectId?: string; status?: string; from?: string; to?: string }) {
    let records: any[] = []
    if (isDbConnected()) {
      const q: any = { studentId }
      if (filters.subjectId) q.subjectId = filters.subjectId
      if (filters.status) q.status = filters.status
      records = await AttendanceRecordModel.find(q)
        .populate('subjectId', 'name code credits subjectType')
        .populate('sessionId', 'sessionCode startTime endTime section classroomId')
        .populate('facultyId', 'name erpId')
        .sort({ markedAt: -1 })
        .lean()
    } else {
      const [subs, sessions, users] = await Promise.all([
        academicService.listSubjects({}),
        this._hydrateSessions(memStore.sessions),
        userService.getAllUsersRaw(),
      ])
      const subMap = new Map(subs.map((s) => [refId(s), s]))
      const sessMap = new Map(sessions.map((s) => [refId(s), s]))
      const userMap = new Map(users.map((u) => [refId(u), u]))

      records = memStore.records
        .filter((r) => refId(r.studentId) === studentId)
        .filter((r) => (!filters.subjectId || refId(r.subjectId) === filters.subjectId))
        .filter((r) => (!filters.status || r.status === filters.status))
        .map((r) => ({
          ...r,
          location: undefined, // Minimize coordinates
          subjectId: subMap.get(refId(r.subjectId)) || r.subjectId,
          sessionId: sessMap.get(refId(r.sessionId)) || r.sessionId,
          facultyId: userMap.get(refId(r.facultyId)) || r.facultyId,
        }))
        .sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime())
    }

    if (filters.from) {
      const fromTs = new Date(filters.from).getTime()
      records = records.filter((r) => new Date(r.markedAt).getTime() >= fromTs)
    }
    if (filters.to) {
      const toTs = new Date(filters.to).getTime() + 86400000
      records = records.filter((r) => new Date(r.markedAt).getTime() <= toTs)
    }

    return records
  },

  async getStudentSummary(studentId: string) {
    if (isDbConnected() && mongoose.isValidObjectId(studentId)) {
      const stuObjId = new mongoose.Types.ObjectId(studentId)
      const [statusRows, recentRecords, activeEnr] = await Promise.all([
        AttendanceRecordModel.aggregate([
          { $match: { studentId: stuObjId } },
          {
            $group: {
              _id: { subjectId: '$subjectId', status: '$status' },
              count: { $sum: 1 },
            },
          },
        ]),
        AttendanceRecordModel.find({ studentId })
          .select('subjectId sessionId status markedAt distanceFromClassroom verificationStatus')
          .populate('subjectId', 'name code')
          .populate('sessionId', 'sessionCode startTime')
          .sort({ markedAt: -1 })
          .limit(8)
          .lean(),
        EnrollmentModel.findOne({ student: studentId, status: 'active' })
          .select('program semester')
          .sort({ createdAt: -1 })
          .lean(),
      ])

      const subjects = activeEnr
        ? await SubjectModel.find({
            program: (activeEnr as any).program,
            semester: (activeEnr as any).semester,
          })
            .select('name code credits subjectType')
            .lean()
        : []

      let present = 0
      let late = 0
      let absent = 0
      let excused = 0
      const perSub = new Map<string, { attended: number; total: number }>()

      for (const row of statusRows) {
        const st = String(row._id?.status || '')
        const subKey = String(row._id?.subjectId || '')
        const cnt = Number(row.count || 0)

        if (st === 'present') present += cnt
        else if (st === 'late') late += cnt
        else if (st === 'absent') absent += cnt
        else if (st === 'excused') excused += cnt

        if (st !== 'rejected' && st !== 'pending') {
          const cur = perSub.get(subKey) || { attended: 0, total: 0 }
          cur.total += cnt
          if (st === 'present' || st === 'late' || st === 'excused') cur.attended += cnt
          perSub.set(subKey, cur)
        }
      }

      const attended = present + late + excused
      const total = attended + absent
      const overallPercentage = total > 0 ? Number(((attended / total) * 100).toFixed(1)) : 100

      const subjectBreakdown = subjects.map((sub: any) => {
        const sid = refId(sub)
        const bucket = perSub.get(sid) || { attended: 0, total: 0 }
        const pct = bucket.total > 0 ? Number(((bucket.attended / bucket.total) * 100).toFixed(1)) : 100
        return {
          subjectId: sid,
          code: sub.code,
          name: sub.name,
          attended: bucket.attended,
          total: bucket.total,
          percentage: pct,
          atRisk: bucket.total > 0 && pct < 75,
        }
      })

      return {
        overallPercentage,
        attended,
        total,
        present,
        late,
        absent,
        excused,
        subjects: subjectBreakdown,
        recentRecords,
      }
    }

    const records = await this.getStudentHistory(studentId, {})
    const enrollments = await academicService.listEnrollments({ student: studentId, status: 'active' })
    const activeEnr = enrollments[0]
    const subjects = activeEnr
      ? await academicService.listSubjects({
          program: refId(activeEnr.program),
          semester: refId(activeEnr.semester),
        })
      : []

    const countable = records.filter((r) => r.status !== 'rejected' && r.status !== 'pending')
    const attended = countable.filter((r) => r.status === 'present' || r.status === 'late' || r.status === 'excused').length
    const total = countable.length
    const overallPercentage = total > 0 ? Number(((attended / total) * 100).toFixed(1)) : 100

    const subjectBreakdown = subjects.map((sub) => {
      const sid = refId(sub)
      const subRecs = countable.filter((r) => refId(r.subjectId) === sid)
      const subAtt = subRecs.filter((r) => r.status === 'present' || r.status === 'late' || r.status === 'excused').length
      const pct = subRecs.length > 0 ? Number(((subAtt / subRecs.length) * 100).toFixed(1)) : 100
      return {
        subjectId: sid,
        code: sub.code,
        name: sub.name,
        attended: subAtt,
        total: subRecs.length,
        percentage: pct,
        atRisk: subRecs.length > 0 && pct < 75,
      }
    })

    return {
      overallPercentage,
      attended,
      total,
      present: records.filter((r) => r.status === 'present').length,
      late: records.filter((r) => r.status === 'late').length,
      absent: records.filter((r) => r.status === 'absent').length,
      excused: records.filter((r) => r.status === 'excused').length,
      subjects: subjectBreakdown,
      recentRecords: records.slice(0, 8),
    }
  },

  async getFacultyHistory(facultyId: string, filters: { subjectId?: string; status?: string; from?: string; to?: string }) {
    let sessions = await this.listSessions({ facultyId, subjectId: filters.subjectId, status: filters.status })
    if (filters.from) {
      const fromTs = new Date(filters.from).getTime()
      sessions = sessions.filter((s) => new Date(s.startTime).getTime() >= fromTs)
    }
    if (filters.to) {
      const toTs = new Date(filters.to).getTime() + 86400000
      sessions = sessions.filter((s) => new Date(s.startTime).getTime() <= toTs)
    }
    return sessions
  },

  async getAdminOverview() {
    if (isDbConnected()) {
      const [statusAgg, recentSessions, recSummary, logs, depts, progs, classrooms] = await Promise.all([
        AttendanceSessionModel.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        AttendanceSessionModel.find()
          .populate('subjectId', 'name code')
          .populate('facultyId', 'name erpId')
          .populate('classroomId', 'roomNumber building')
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),
        AttendanceRecordModel.aggregate([
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              countable: {
                $sum: {
                  $cond: [{ $and: [{ $ne: ['$status', 'rejected'] }, { $ne: ['$status', 'pending'] }] }, 1, 0],
                },
              },
              attended: {
                $sum: { $cond: [{ $in: ['$status', ['present', 'late', 'excused']] }, 1, 0] },
              },
              flagged: {
                $sum: { $cond: [{ $in: ['$verificationStatus', ['suspicious', 'needs_review']] }, 1, 0] },
              },
            },
          },
        ]),
        this.getAuditLogs({ limit: 10 }),
        academicService.listDepartments({}),
        academicService.listPrograms({}),
        academicService.listClassrooms({}),
      ])

      const byStatus = new Map<string, number>(statusAgg.map((r: any) => [String(r._id), Number(r.count || 0)]))
      const totalSessions = Array.from(byStatus.values()).reduce((a, b) => a + b, 0)
      const agg = recSummary[0] || { total: 0, countable: 0, attended: 0, flagged: 0 }
      const overallRate = agg.countable > 0 ? Number(((agg.attended / agg.countable) * 100).toFixed(1)) : 0

      return {
        totalSessions,
        activeSessionsCount: byStatus.get('active') || 0,
        pausedSessionsCount: byStatus.get('paused') || 0,
        completedSessionsCount: byStatus.get('completed') || 0,
        totalAttendanceRecords: agg.total,
        overallAttendanceRate: overallRate,
        flaggedAttemptsCount: agg.flagged,
        departmentsCount: depts.length,
        programsCount: progs.length,
        classroomsCount: classrooms.length,
        recentSessions,
        recentAuditLogs: logs.slice(0, 10),
      }
    }

    const [sessions, logs, depts, progs, classrooms] = await Promise.all([
      this.listSessions({}),
      this.getAuditLogs({ limit: 20 }),
      academicService.listDepartments({}),
      academicService.listPrograms({}),
      academicService.listClassrooms({}),
    ])

    const countable = memStore.records.filter((r) => r.status !== 'rejected' && r.status !== 'pending')
    const attended = countable.filter((r) => r.status === 'present' || r.status === 'late' || r.status === 'excused').length
    const overallRate = countable.length > 0 ? Number(((attended / countable.length) * 100).toFixed(1)) : 0

    return {
      totalSessions: sessions.length,
      activeSessionsCount: sessions.filter((s) => s.status === 'active').length,
      pausedSessionsCount: sessions.filter((s) => s.status === 'paused').length,
      completedSessionsCount: sessions.filter((s) => s.status === 'completed').length,
      totalAttendanceRecords: memStore.records.length,
      overallAttendanceRate: overallRate,
      flaggedAttemptsCount: memStore.records.filter((r) => r.verificationStatus === 'suspicious' || r.verificationStatus === 'needs_review').length,
      departmentsCount: depts.length,
      programsCount: progs.length,
      classroomsCount: classrooms.length,
      recentSessions: sessions.slice(0, 10),
      recentAuditLogs: logs.slice(0, 10),
    }
  },

  async getAdminReports() {
    const [sessions, allRecords, depts, progs, classrooms, subjects] = await Promise.all([
      this.listSessions({}),
      isDbConnected() ? AttendanceRecordModel.find().lean() : Promise.resolve(memStore.records),
      academicService.listDepartments({}),
      academicService.listPrograms({}),
      academicService.listClassrooms({}),
      academicService.listSubjects({}),
    ])

    const programBreakdown = progs.map((p) => {
      const pid = refId(p)
      const pSessions = sessions.filter((s) => refId(s.programId) === pid)
      const pSessIds = new Set(pSessions.map((s) => refId(s)))
      const recs = allRecords.filter((r) => pSessIds.has(refId(r.sessionId)))
      const stats = this._computeStats(recs)
      return {
        programId: pid,
        code: p.code,
        name: p.name,
        department: p.department?.name || '',
        sessionsCount: pSessions.length,
        ...stats,
      }
    })

    const departmentBreakdown = depts.map((d) => {
      const did = refId(d)
      const deptSubIds = new Set(subjects.filter((s) => refId(s.department) === did).map((s) => refId(s)))
      const recs = allRecords.filter((r) => deptSubIds.has(refId(r.subjectId)))
      return {
        departmentId: did,
        code: d.code,
        name: d.name,
        sessionsCount: sessions.filter((s) => deptSubIds.has(refId(s.subjectId))).length,
        ...this._computeStats(recs),
      }
    })

    const classroomBreakdown = classrooms.map((c) => {
      const cid = refId(c)
      const roomSessions = sessions.filter((s) => refId(s.classroomId) === cid)
      return {
        classroomId: cid,
        roomNumber: c.roomNumber,
        building: c.building,
        sessionsCount: roomSessions.length,
        geofenceRadius: c.geofenceRadius,
      }
    })

    return { programBreakdown, departmentBreakdown, classroomBreakdown }
  },

  async getAuditLogs(filters: { sessionId?: string; action?: string; limit?: number }) {
    const limit = filters.limit || 50
    if (isDbConnected()) {
      const q: any = {}
      if (filters.sessionId) q.sessionId = filters.sessionId
      if (filters.action) q.action = filters.action.toUpperCase()
      return await AttendanceAuditLogModel.find(q)
        .populate('actorId', 'name erpId role')
        .populate('studentId', 'name erpId')
        .populate('sessionId', 'sessionCode section')
        .sort({ timestamp: -1 })
        .limit(limit)
        .lean()
    }

    const users = await userService.getAllUsersRaw()
    const userMap = new Map(users.map((u) => [refId(u), { _id: refId(u), name: u.name, erpId: u.erpId, role: u.role }]))
    const sessMap = new Map(memStore.sessions.map((s) => [refId(s), { _id: refId(s), sessionCode: s.sessionCode, section: s.section }]))

    return memStore.auditLogs
      .filter((l) => (!filters.sessionId || refId(l.sessionId) === filters.sessionId))
      .filter((l) => (!filters.action || l.action === filters.action.toUpperCase()))
      .slice(0, limit)
      .map((l) => ({
        ...l,
        actorId: userMap.get(refId(l.actorId)) || l.actorId,
        studentId: l.studentId ? userMap.get(refId(l.studentId)) || l.studentId : null,
        sessionId: l.sessionId ? sessMap.get(refId(l.sessionId)) || l.sessionId : null,
      }))
  },

  // ─── Live Face Biometric Enrollment & Verification ──────────────────────────
  async _getEnrolledFaceTemplate(studentId: string): Promise<FaceTemplateEntry | null> {
    const cached = memStore.faceTemplates.get(studentId)
    if (cached && cached.descriptor.length >= 16) return cached

    const user = await userService.findById(studentId)
    if (user?.faceDescriptor && Array.isArray(user.faceDescriptor) && user.faceDescriptor.length >= 16) {
      const entry: FaceTemplateEntry = {
        descriptor: normalizeFaceDescriptor(user.faceDescriptor),
        enrolledAt: user.faceEnrolledAt ? new Date(user.faceEnrolledAt) : new Date(),
        snapshot: user.faceSnapshot || '',
      }
      memStore.faceTemplates.set(studentId, entry)
      return entry
    }
    return null
  },

  async getStudentFaceStatus(studentId: string) {
    const [tpl, user] = await Promise.all([
      this._getEnrolledFaceTemplate(studentId),
      userService.findById(studentId),
    ])
    const adminResetAt = memStore.adminResets.get(studentId) || user?.faceResetAt || null
    return {
      enrolled: Boolean(tpl),
      enrolledAt: tpl?.enrolledAt || null,
      descriptorDimensions: tpl?.descriptor?.length || 0,
      hasSnapshot: Boolean(tpl?.snapshot),
      snapshot: tpl?.snapshot || '',
      lockedForStudent: Boolean(tpl),
      adminResetAt,
    }
  },

  async enrollStudentFace(params: {
    studentId: string
    descriptor: number[]
    snapshot?: string
    actorId?: string
    actorRole?: string
  }) {
    const { studentId, snapshot, actorId, actorRole = 'student' } = params
    const student = await userService.findById(studentId)
    if (!student) throw new AppValidationError('Student profile not found.', 404)

    const existing = await this._getEnrolledFaceTemplate(studentId)
    const isAdminActor = actorRole === 'admin'
    if (existing && !isAdminActor) {
      await this.recordAudit({
        actorId: actorId || studentId,
        studentId,
        action: 'FACE_REENROLL_BLOCKED',
        reason: 'Student attempted to overwrite one-time enrolled Face ID',
      })
      throw new AppValidationError(
        'Face ID can only be added once. Only an Administrator can edit or reset your Face ID.',
        403,
        { code: 'FACE_ALREADY_ENROLLED' }
      )
    }

    const normalized = normalizeFaceDescriptor(params.descriptor)
    const enrolledAt = new Date()
    const cleanSnapshot = typeof snapshot === 'string' && snapshot.startsWith('data:image/')
      ? snapshot.slice(0, 120000)
      : ''

    memStore.adminResets.delete(studentId)
    memStore.faceTemplates.set(studentId, {
      descriptor: normalized,
      enrolledAt,
      snapshot: cleanSnapshot,
    })
    savePersistedFaceTemplates(memStore.faceTemplates, memStore.adminResets)

    // Invalidate any prior unconsumed face verification passes when template changes
    for (const [k, pass] of memStore.facePasses.entries()) {
      if (pass.studentId === studentId && !pass.consumed) {
        memStore.facePasses.delete(k)
      }
    }

    await userService.updateUser(studentId, {
      faceDescriptor: normalized,
      faceEnrolledAt: enrolledAt,
      faceSnapshot: cleanSnapshot,
      faceResetAt: null,
    })

    const isAdminOverride = Boolean(existing && isAdminActor)
    await this.recordAudit({
      actorId: actorId || studentId,
      studentId,
      action: isAdminOverride ? 'FACE_UPDATED_BY_ADMIN' : 'FACE_ENROLLED',
      newValue: { dimensions: normalized.length, enrolledAt },
      reason: isAdminOverride
        ? 'Administrator updated student Face ID template'
        : 'Student completed one-time Face ID enrollment',
    })

    return {
      enrolled: true,
      enrolledAt,
      descriptorDimensions: normalized.length,
      lockedForStudent: true,
    }
  },

  async adminResetStudentFace(params: { studentId: string; actorId: string; actorRole: string }) {
    if (params.actorRole !== 'admin') {
      throw new AppValidationError('Only administrators can reset student Face ID.', 403, {
        code: 'ADMIN_ONLY',
      })
    }
    const student = await userService.findById(params.studentId)
    if (!student) throw new AppValidationError('Student profile not found.', 404)

    const resetAt = new Date()
    memStore.faceTemplates.delete(params.studentId)
    memStore.adminResets.set(params.studentId, resetAt)
    savePersistedFaceTemplates(memStore.faceTemplates, memStore.adminResets)
    for (const [k, pass] of memStore.facePasses.entries()) {
      if (pass.studentId === params.studentId) {
        memStore.facePasses.delete(k)
      }
    }

    await userService.updateUser(params.studentId, {
      faceDescriptor: [],
      faceEnrolledAt: null,
      faceSnapshot: '',
      faceResetAt: resetAt,
    })

    await this.recordAudit({
      actorId: params.actorId,
      studentId: params.studentId,
      action: 'FACE_RESET_BY_ADMIN',
      reason: 'Administrator reset student Face ID to allow fresh one-time enrollment',
    })

    return {
      enrolled: false,
      enrolledAt: null,
      lockedForStudent: false,
    }
  },

  async verifyStudentFace(params: {
    studentId: string
    sessionId?: string
    descriptor: number[]
    livenessPassed?: boolean
    snapshot?: string
  }) {
    const { studentId, sessionId, livenessPassed, snapshot } = params
    const student = await userService.findById(studentId)
    if (!student) throw new AppValidationError('Student profile not found.', 404)
    if (student.status !== 'active') {
      throw new AppValidationError('Student account is inactive or suspended.', 403)
    }

    if (livenessPassed === false) {
      if (sessionId) await this._flagFailure(sessionId, studentId, 'FACE_LIVENESS_FAILED')
      throw new AppValidationError('Liveness check failed. Keep your face steady and well-lit.', 400, {
        code: 'FACE_LIVENESS_FAILED',
      })
    }

    const liveDescriptor = normalizeFaceDescriptor(params.descriptor)
    let enrolled = await this._getEnrolledFaceTemplate(studentId)
    let autoEnrolled = false
    let similarity = 0.98

    if (!enrolled) {
      // First-time seamless enrollment during live check-in
      await this.enrollStudentFace({ studentId, descriptor: liveDescriptor, snapshot })
      enrolled = await this._getEnrolledFaceTemplate(studentId)
      autoEnrolled = true
    } else {
      similarity = cosineSimilarity(liveDescriptor, enrolled.descriptor)
    }

    const confidenceScore = Math.max(0, Math.min(100, Math.round(((similarity + 1) / 2) * 100)))
    const matchPercent = Math.max(0, Math.min(100, Math.round(similarity * 100)))

    if (!autoEnrolled && similarity < FACE_MATCH_THRESHOLD) {
      if (sessionId) await this._flagFailure(sessionId, studentId, 'FACE_MISMATCH')
      await this.recordAudit({
        actorId: studentId,
        studentId,
        sessionId: sessionId || null,
        action: 'VERIFICATION_FAILED',
        newValue: { matchPercent, threshold: Math.round(FACE_MATCH_THRESHOLD * 100) },
        reason: `Face verification mismatch (${matchPercent}% similarity)`,
      })
      throw new AppValidationError(
        `Face did not match your enrolled template (${matchPercent}% match). Improve lighting or contact Admin for reset.`,
        403,
        { code: 'FACE_MISMATCH', matchPercent, confidenceScore }
      )
    }

    const rawPass = crypto.randomBytes(24).toString('hex')
    const passHash = sha256(rawPass)
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000)

    memStore.facePasses.set(passHash, {
      passHash,
      sessionId: sessionId || undefined,
      studentId,
      confidenceScore: autoEnrolled ? 98 : matchPercent,
      method: autoEnrolled ? 'first_checkin_enroll' : 'live_biometric_match',
      expiresAt,
      consumed: false,
    })

    await this.recordAudit({
      actorId: studentId,
      studentId,
      sessionId: sessionId || null,
      action: 'FACE_VERIFIED',
      newValue: {
        confidenceScore: autoEnrolled ? 98 : matchPercent,
        autoEnrolled,
      },
      reason: autoEnrolled
        ? 'First-time Face ID enrolled and verified'
        : `Live biometric match passed (${matchPercent}%)`,
    })

    return {
      verified: true,
      autoEnrolled,
      facePassToken: rawPass,
      confidenceScore: autoEnrolled ? 98 : matchPercent,
      expiresAt,
    }
  },
}
