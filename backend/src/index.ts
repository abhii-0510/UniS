import express from 'express'
import http from 'http'
import fs from 'fs'
import path from 'path'
import { Server as SocketIO } from 'socket.io'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import session from 'express-session'
import rateLimit from 'express-rate-limit'
import dotenv from 'dotenv'
dotenv.config()

import mongoose from 'mongoose'
import { connectDB, isDbConnected } from './config/db'
import { userService } from './services/userService'
import { seedPhase2Data } from './services/seedDataPhase2'
import { seedPhase3Data } from './services/seedDataPhase3'
import { seedPhase5Data } from './services/seedDataPhase5'
import { seedPhase6Data } from './services/seedDataPhase6'
import { academicService, refId } from './services/academicService'
import { attendanceEngine, registerAttendanceSocketEmitter } from './services/attendanceEngine.service'
import { registerNotificationSocketEmitter } from './modules/notifications/notification.store'
import { wirePhase5EventBridges } from './modules/notifications/eventBridge'
import { verifyToken } from './utils/jwt'
import {
  registerSocketCountProvider,
  requestMetricsMiddleware,
} from './middleware/requestMetrics'
import { authRouter } from './routes/auth.routes'
import { usersRouter } from './routes/users.routes'
import { departmentsRouter } from './routes/departments.routes'
import { programsRouter } from './routes/programs.routes'
import { academicYearsRouter } from './routes/academicYears.routes'
import { semestersRouter } from './routes/semesters.routes'
import { subjectsRouter } from './routes/subjects.routes'
import { classroomsRouter } from './routes/classrooms.routes'
import { enrollmentsRouter } from './routes/enrollments.routes'
import { timetableRouter } from './routes/timetable.routes'
import { universityRouter, facultyRouter } from './routes/university.routes'
import { statsRouter } from './routes/stats.routes'
import { attendanceRouter } from './modules/attendance/attendance.routes'
import { analyticsRouter } from './modules/ai/analytics.routes'
import { aiRouter } from './modules/ai/ai.routes'
import {
  notificationsRouter,
  announcementsRouter,
  notificationPreferencesRouter,
  facultyNotificationsRouter,
  adminNotificationsRouter,
  correctionRequestsRouter,
} from './modules/notifications/notification.routes'
import { reportingRouter } from './modules/reporting/reporting.routes'
import { adminAuditRouter } from './modules/audit/audit.routes'
import {
  guardianRouter,
  studentGuardianRouter,
  adminGuardianRouter,
} from './modules/guardian/guardian.routes'
import {
  publicSystemRouter,
  adminSystemHealthRouter,
  adminJobsRouter,
  adminBackupsRouter,
  adminConfigRouter,
} from './modules/adminOps/adminOps.routes'
import { backgroundJobsService } from './modules/adminOps/backgroundJobs.service'
import { systemConfigService } from './modules/adminOps/systemConfig.service'
import { errorHandler } from './shared/middleware/errorHandler'
import { notFound } from './shared/middleware/notFound'

const PORT = parseInt(process.env.PORT ?? '4000', 10)
const WEB_ORIGIN = process.env.WEB_ORIGIN ?? 'http://localhost:5173'
const ALLOWED_ORIGINS = [
  ...WEB_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean),
  process.env.RENDER_EXTERNAL_URL?.trim(),
  process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.trim()}` : undefined,
].filter((s): s is string => Boolean(s))
const IS_PROD = process.env.NODE_ENV === 'production'
if (IS_PROD && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.includes('development-mode'))) {
  throw new Error('FATAL SECURITY ERROR: A strong SESSION_SECRET must be set in production.')
}
const SESSION_SECRET = process.env.SESSION_SECRET ?? 'unis-secret-key-session'

const PRIVATE_LAN_ORIGIN_RE =
  /^https?:\/\/(?:localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})(?::\d+)?$/i

function isOriginPermitted(origin?: string): boolean {
  if (!origin) return true
  if (ALLOWED_ORIGINS.includes(origin)) return true
  if (!IS_PROD && PRIVATE_LAN_ORIGIN_RE.test(origin)) return true
  return false
}

const app = express()
app.set('trust proxy', 1)
const httpServer = http.createServer(app)

// ─── Socket.IO with JWT Auth & Authorized Room Subscriptions ─────────────────
export const io = new SocketIO(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (isOriginPermitted(origin)) callback(null, true)
      else callback(new Error('Socket origin rejected by CORS policy'))
    },
    credentials: true,
  },
})

registerAttendanceSocketEmitter((room, event, payload) => {
  io.to(room).emit(event, payload)
})

registerNotificationSocketEmitter((room, event, payload) => {
  io.to(room).emit(event, payload)
})

registerSocketCountProvider(() => io.engine.clientsCount)

wirePhase5EventBridges()

io.use((socket, next) => {
  const authToken =
    socket.handshake.auth?.token ||
    (typeof socket.handshake.headers?.authorization === 'string' &&
    socket.handshake.headers.authorization.startsWith('Bearer ')
      ? socket.handshake.headers.authorization.split(' ')[1]
      : undefined)

  if (!authToken) {
    return next(new Error('Authentication required for real-time socket'))
  }
  const decoded = verifyToken(authToken)
  if (!decoded || (isDbConnected() && !mongoose.isValidObjectId(decoded.userId))) {
    return next(new Error('Invalid or expired socket authentication token'))
  }
  socket.data.user = decoded
  next()
})

io.on('connection', (socket) => {
  const user = socket.data.user
  const normalizedRole = user.role === 'employee' ? 'faculty' : user.role

  // Verified user-specific & role-based real-time notification rooms
  socket.join(`user:${user.userId}`)
  socket.join(`role:${normalizedRole}`)

  socket.on('join-session', async (sessionId: string, ack?: (resp: any) => void) => {
    try {
      const targetSession = await attendanceEngine.getSessionById(sessionId)
      if (!targetSession) {
        const err = { ok: false, message: 'Session not found' }
        ack?.(err)
        socket.emit('socket:error', err)
        return
      }

      if (normalizedRole === 'admin') {
        socket.join(`session:${sessionId}`)
        socket.join(`session:${sessionId}:staff`)
        ack?.({ ok: true, scope: 'staff', sessionId })
        return
      }

      if (normalizedRole === 'faculty') {
        if (refId(targetSession.facultyId) !== user.userId) {
          const err = { ok: false, message: 'Forbidden: Only assigned faculty can monitor this session' }
          ack?.(err)
          socket.emit('socket:error', err)
          return
        }
        socket.join(`session:${sessionId}`)
        socket.join(`session:${sessionId}:staff`)
        ack?.({ ok: true, scope: 'staff', sessionId })
        return
      }

      if (normalizedRole === 'student') {
        const enrollments = await academicService.listEnrollments({
          student: user.userId,
          program: refId(targetSession.programId),
          semester: refId(targetSession.semesterId),
          section: targetSession.section,
          status: 'active',
        })
        if (enrollments.length === 0) {
          const err = { ok: false, message: 'Forbidden: Not enrolled in this class section' }
          ack?.(err)
          socket.emit('socket:error', err)
          return
        }
        // Students only join public session status room (never staff PII/records room)
        socket.join(`session:${sessionId}`)
        ack?.({ ok: true, scope: 'student', sessionId })
        return
      }

      const err = { ok: false, message: 'Unauthorized role for session subscription' }
      ack?.(err)
      socket.emit('socket:error', err)
    } catch (e: any) {
      ack?.({ ok: false, message: e?.message || 'Subscription failed' })
    }
  })

  socket.on('leave-session', (sessionId: string) => {
    socket.leave(`session:${sessionId}`)
    socket.leave(`session:${sessionId}:staff`)
  })
})

// ─── Security & Core middleware ───────────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // Allow Leaflet map tiles, data:image QR/face snapshots, and inline/SPA assets in single-origin deploy
    contentSecurityPolicy: false,
  })
)

app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginPermitted(origin)) {
        callback(null, true)
      } else {
        callback(new Error('Origin rejected by UniS CORS policy'))
      }
    },
    credentials: true,
  })
)

app.use(morgan('dev'))
app.use(requestMetricsMiddleware)
app.use(express.json({ limit: '5mb' }))
app.use(express.urlencoded({ extended: true }))

// ─── Rate limiting for Auth ───────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: 'Too many requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
})

// ─── Session ──────────────────────────────────────────────────────────────────
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: IS_PROD ? 'strict' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
)

// ─── Health check ─────────────────────────────────────────────────────────────
app.get(['/health', '/api/v1/health'], async (_req, res) => {
  const cfg = await systemConfigService.getConfig().catch(() => null)
  res.json({
    status: 'ok',
    system: 'UniS - University Intelligence System',
    tagline: cfg?.brandTagline || 'Every Presence Verified. Every Campus Smarter.',
    university: cfg?.universityName || process.env.UNIVERSITY_NAME || 'UniS Campus University',
    shortName: cfg?.universityShortName || process.env.UNIVERSITY_SHORT_NAME || 'UNIS',
    campusLocation: cfg?.campusLocation || process.env.CAMPUS_LOCATION || 'Main Campus',
    version: '7.0.0-phase7',
    time: new Date().toISOString(),
  })
})

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/v1/auth', authLimiter, authRouter)
app.use('/api/v1/users', usersRouter)
app.use('/api/v1/departments', departmentsRouter)
app.use('/api/v1/programs', programsRouter)
app.use('/api/v1/academic-years', academicYearsRouter)
app.use('/api/v1/semesters', semestersRouter)
app.use('/api/v1/subjects', subjectsRouter)
app.use('/api/v1/classrooms', classroomsRouter)
app.use('/api/v1/enrollments', enrollmentsRouter)
app.use('/api/v1/timetable', timetableRouter)
app.use('/api/v1/university', universityRouter)
app.use('/api/v1/faculty', facultyRouter)
app.use('/api/v1/stats', statsRouter)
app.use('/api/v1/attendance/correction-requests', correctionRequestsRouter)
app.use('/api/attendance/correction-requests', correctionRequestsRouter)
app.use('/api/v1/attendance', attendanceRouter)
app.use('/api/attendance', attendanceRouter)
app.use('/api/v1/analytics', analyticsRouter)
app.use('/api/analytics', analyticsRouter)
app.use('/api/v1/ai', aiRouter)
app.use('/api/ai', aiRouter)
app.use('/api/v1/notifications', notificationsRouter)
app.use('/api/notifications', notificationsRouter)
app.use('/api/v1/announcements', announcementsRouter)
app.use('/api/announcements', announcementsRouter)
app.use('/api/v1/notification-preferences', notificationPreferencesRouter)
app.use('/api/notification-preferences', notificationPreferencesRouter)
app.use('/api/v1/faculty/notifications', facultyNotificationsRouter)
app.use('/api/faculty/notifications', facultyNotificationsRouter)
app.use('/api/v1/admin/notifications', adminNotificationsRouter)
app.use('/api/admin/notifications', adminNotificationsRouter)
app.use('/api/v1/reports', reportingRouter)
app.use('/api/reports', reportingRouter)
app.use('/api/v1/admin/audit-logs', adminAuditRouter)
app.use('/api/admin/audit-logs', adminAuditRouter)
app.use('/api/v1/guardian', guardianRouter)
app.use('/api/guardian', guardianRouter)
app.use('/api/v1/student/guardian-links', studentGuardianRouter)
app.use('/api/student/guardian-links', studentGuardianRouter)
app.use('/api/v1/admin/guardians', adminGuardianRouter)
app.use('/api/admin/guardians', adminGuardianRouter)
app.use('/api/v1/system', publicSystemRouter)
app.use('/api/system', publicSystemRouter)
app.use('/api/v1/admin/system-health', adminSystemHealthRouter)
app.use('/api/admin/system-health', adminSystemHealthRouter)
app.use('/api/v1/admin/jobs', adminJobsRouter)
app.use('/api/admin/jobs', adminJobsRouter)
app.use('/api/v1/admin/backups', adminBackupsRouter)
app.use('/api/admin/backups', adminBackupsRouter)
app.use('/api/v1/admin/config', adminConfigRouter)
app.use('/api/admin/config', adminConfigRouter)

// ─── Production Single-Origin Static SPA Hosting ──────────────────────────────
const FRONTEND_DIST_CANDIDATES = [
  path.resolve(__dirname, '../../frontend/dist'),
  path.resolve(process.cwd(), '../frontend/dist'),
  path.resolve(process.cwd(), 'frontend/dist'),
]
const FRONTEND_DIST = FRONTEND_DIST_CANDIDATES.find((dir) => fs.existsSync(path.join(dir, 'index.html')))
if (FRONTEND_DIST) {
  app.use(express.static(FRONTEND_DIST))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path === '/health') {
      return next()
    }
    return res.sendFile(path.join(FRONTEND_DIST, 'index.html'))
  })
}

// ─── Error handling ───────────────────────────────────────────────────────────
app.use(notFound)
app.use(errorHandler)

// ─── Bootstrap Server ─────────────────────────────────────────────────────────
async function startServer() {
  await connectDB()
  await userService.initDb()
  await seedPhase2Data()
  await systemConfigService.getConfig()
  await backgroundJobsService.initJobs()

  if (process.env.SEED_SAMPLE_DATA === 'true') {
    await seedPhase3Data()
    await Promise.all([seedPhase5Data(), seedPhase6Data()])
  }

  // Background job scheduler (notifications, reports, health, cleanups, consistency, backups)
  if (process.env.NODE_ENV !== 'test') {
    backgroundJobsService.startScheduler()
  }

  const cfg = await systemConfigService.getConfig()
  httpServer.listen(PORT, () => {
    console.log(`\n======================================================`)
    console.log(`🚀 UniS API running on http://localhost:${PORT}`)
    console.log(`🏛️  Institution: ${cfg.universityName} (${cfg.universityShortName})`)
    console.log(`📡 Environment: ${process.env.NODE_ENV ?? 'development'}`)
    console.log(`🔗 CORS Origin: ${WEB_ORIGIN}`)
    console.log(`======================================================\n`)
  })
}

if (process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => {
    console.error('Fatal server startup error:', err)
  })
}

export default app
export { httpServer }
