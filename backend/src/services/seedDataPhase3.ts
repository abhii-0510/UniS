import crypto from 'crypto'
import { AttendanceSessionModel } from '../models/AttendanceSession.model'
import { AttendanceRecordModel } from '../models/AttendanceRecord.model'
import { QRTokenModel } from '../models/QRToken.model'
import { isDbConnected } from '../config/db'
import { academicService, refId } from './academicService'
import { userService } from './userService'
import { BTCSE_STUDENTS } from './seedData'
import { attendanceEngine, sha256 } from './attendanceEngine.service'

let seededMemPhase3 = false

/**
 * Returns a Date at least `minDaysAgo` in the past matching `targetDay` (0=Sun..6=Sat).
 */
function pastDateOnWeekday(minDaysAgo: number, targetDay: number, hour = 10): Date {
  const d = new Date(Date.now() - minDaysAgo * 86400000)
  d.setHours(hour, 0, 0, 0)
  while (d.getDay() !== targetDay) {
    d.setDate(d.getDate() - 1)
  }
  return d
}

export async function seedPhase3Data(): Promise<void> {
  try {
    const [ananya, vikram, abhinav, priya, sneha, subjects, rooms, programs, semesters, allUsers] = await Promise.all([
      userService.findByEmailOrErpId('faculty@dbuu.ac.in'),
      userService.findByEmailOrErpId('v.joshi@dbuu.ac.in'),
      userService.findByEmailOrErpId('student@dbuu.ac.in'),
      userService.findByEmailOrErpId('priya.n@dbuu.ac.in'),
      userService.findByEmailOrErpId('sneha.bisht@dbuu.ac.in'),
      academicService.listSubjects({}),
      academicService.listClassrooms({}),
      academicService.listPrograms({}),
      academicService.listSemesters({}),
      userService.getAllUsersRaw(),
    ])

    const subDbms = subjects.find((s) => s.code === 'CS-301')
    const subDsa = subjects.find((s) => s.code === 'CS-302')
    const subOs = subjects.find((s) => s.code === 'CS-303')
    const subBt = subjects.find((s) => s.code === 'BT-301')
    const sub5Ooad = subjects.find((s) => s.code === '24CSE301')
    const sub5Mp = subjects.find((s) => s.code === '24CSE302')
    const sub5Se = subjects.find((s) => s.code === '24CSE303')
    const sub5Crypto = subjects.find((s) => s.code === '24CSE304')
    const sub5WebApi = subjects.find((s) => s.code === '24CSE305')
    const sub5Dsa = subjects.find((s) => s.code === 'DSA01')
    const roomA204 = rooms.find((r) => r.roomNumber === 'A-204')
    const roomA205 = rooms.find((r) => r.roomNumber === 'A-205')
    const roomSem1 = rooms.find((r) => r.roomNumber === 'SEMINAR HALL-1') || roomA205
    const room1118 = rooms.find((r) => r.roomNumber === '1118') || roomA204
    const progCse = programs.find((p) => p.code === 'BTECH-CSE')
    const progBt = programs.find((p) => p.code === 'BTECH-BT')
    const sem3 = semesters.find((s) => s.semesterNumber === 3 && refId(s.program) === refId(progCse))
    const sem5 = semesters.find((s) => s.semesterNumber === 5 && refId(s.program) === refId(progCse)) || sem3
    const semBt3 = semesters.find((s) => s.semesterNumber === 3 && refId(s.program) === refId(progBt))

    if (!ananya || !vikram || !abhinav || !subDbms || !subDsa || !roomA204 || !roomA205 || !progCse || !sem3) {
      return
    }

    const userIdByErp = new Map<string, string>(
      allUsers.filter((u: any) => u.erpId).map((u: any) => [String(u.erpId).toUpperCase(), refId(u)])
    )
    const sumitId = userIdByErp.get('DBUU-FAC-322') || refId(ananya)
    const rakeshId = userIdByErp.get('DBUU-FAC-323') || refId(ananya)
    const vijayashreeId = userIdByErp.get('DBUU-FAC-324') || refId(vikram)
    const sanjayId = userIdByErp.get('DBUU-FAC-315') || refId(ananya)
    const mukeshRajputId = userIdByErp.get('DBUU-FAC-325') || refId(ananya)
    const mukeshKumarId = userIdByErp.get('DBUU-FAC-327') || refId(ananya)

    const ananyaId = refId(ananya)
    const vikramId = refId(vikram)
    const abhinavId = refId(abhinav)
    const priyaId = priya ? refId(priya) : null
    const snehaId = sneha ? refId(sneha) : null

    const now = Date.now()
    const yesterdayStart = new Date(now - 24 * 3600 * 1000)
    const yesterdayEnd = new Date(yesterdayStart.getTime() + 50 * 60000)
    const twoDaysStart = new Date(now - 48 * 3600 * 1000)
    const twoDaysEnd = new Date(twoDaysStart.getTime() + 50 * 60000)

    const histMon1 = pastDateOnWeekday(16, 1, 11)
    const histFri1 = pastDateOnWeekday(13, 5, 9)
    const histMon2 = pastDateOnWeekday(9, 1, 9)
    const histWed2 = pastDateOnWeekday(7, 3, 11)
    const histMon3 = pastDateOnWeekday(3, 1, 9)
    const histBtWed = pastDateOnWeekday(14, 3, 14)
    const histBtMon = pastDateOnWeekday(3, 1, 10)

    const buildSessionSpec = (
      code: string,
      sub: any,
      facId: string,
      room: any,
      prog: any,
      sem: any,
      section: string,
      start: Date,
      status: 'completed' | 'scheduled' | 'active',
      endOffsetMin = 50
    ) => {
      const end = new Date(start.getTime() + endOffsetMin * 60000)
      return {
        sessionCode: code,
        subjectId: refId(sub),
        facultyId: facId,
        classroomId: refId(room),
        programId: refId(prog),
        semesterId: refId(sem),
        section,
        timetableEntryId: null,
        startTime: start,
        endTime: end,
        lateWindowEnd: new Date(end.getTime() + 15 * 60000),
        status,
        geofenceEnabled: true,
        qrEnabled: true,
        geofenceRadius: 40,
        qrRotationInterval: 30,
        maxGpsAccuracyMeters: process.env.NODE_ENV === 'test' ? 100 : 2500,
        maxLocationAgeMs: 120000,
        startedAt: status === 'scheduled' ? null : start,
        endedAt: status === 'completed' ? end : null,
      }
    }

    const sessionSpecs = [
      buildSessionSpec('ATT-SEED-LIVE-04', subDsa, vikramId, roomA205, progCse, sem3, 'CS-3A', new Date(now - 10 * 60000), 'active', 60),
      buildSessionSpec('ATT-SEED-SCHED-03', subDbms, ananyaId, roomA204, progCse, sem3, 'CS-3A', new Date(now - 5 * 60000), 'scheduled', 50),
      buildSessionSpec('ATT-SEED-PAST-01', subDbms, ananyaId, roomA204, progCse, sem3, 'CS-3A', yesterdayStart, 'completed'),
      buildSessionSpec('ATT-SEED-PAST-02', subOs || subDbms, ananyaId, roomA204, progCse, sem3, 'CS-3A', twoDaysStart, 'completed'),
      buildSessionSpec('ATT-SEED-HIST-05', subDbms, ananyaId, roomA204, progCse, sem3, 'CS-3A', histMon1, 'completed'),
      buildSessionSpec('ATT-SEED-HIST-06', subOs || subDbms, ananyaId, roomA204, progCse, sem3, 'CS-3A', histFri1, 'completed'),
      buildSessionSpec('ATT-SEED-HIST-07', subDsa, vikramId, roomA205, progCse, sem3, 'CS-3A', histMon2, 'completed'),
      buildSessionSpec('ATT-SEED-HIST-08', subDbms, ananyaId, roomA204, progCse, sem3, 'CS-3A', histWed2, 'completed'),
      buildSessionSpec('ATT-SEED-HIST-09', subOs || subDbms, ananyaId, roomA204, progCse, sem3, 'CS-3A', histMon3, 'completed'),
    ]

    if (subBt && progBt && semBt3) {
      sessionSpecs.push(
        buildSessionSpec('ATT-SEED-HIST-10', subBt, vikramId, roomSem1, progBt, semBt3, 'BT-3A', histBtWed, 'completed'),
        buildSessionSpec('ATT-SEED-HIST-11', subBt, vikramId, roomSem1, progBt, semBt3, 'BT-3A', histBtMon, 'completed')
      )
    }

    if (process.env.NODE_ENV !== 'test' && sub5Ooad && sub5Mp && sub5Se && sub5Crypto && sub5WebApi && room1118 && sem5) {
      if (sub5Ooad && roomSem1) {
        const live5aSpec = buildSessionSpec(
          'ATT-SEED-LIVE-CS5A',
          sub5Ooad,
          sumitId,
          roomSem1,
          progCse,
          sem5,
          'CS-5A',
          new Date(now - 5 * 60000),
          'active',
          120
        )
        live5aSpec.geofenceEnabled = false
        live5aSpec.qrEnabled = false
        ;(live5aSpec as any).faceVerificationEnabled = true
        sessionSpecs.push(live5aSpec)
      }

      const cs5aSubjects = [
        { sub: sub5Ooad, fac: sumitId },
        { sub: sub5Mp, fac: rakeshId },
        { sub: sub5Se, fac: vijayashreeId },
        { sub: sub5Crypto, fac: sanjayId },
        { sub: sub5WebApi, fac: mukeshRajputId },
      ]
      // 100 completed sessions across the 5 CS-5A (Sem 5 Sec A) subjects over past weekdays
      for (let i = 0; i < 100; i++) {
        const pair = cs5aSubjects[i % cs5aSubjects.length]
        const daysAgo = 105 - i
        const slotHour = 9 + (i % 5)
        const start = new Date(now - daysAgo * 86400000)
        start.setHours(slotHour, 40, 0, 0)
        const code = `ATT-SEED-CS5A-${String(i + 1).padStart(3, '0')}`
        sessionSpecs.push(
          buildSessionSpec(code, pair.sub, pair.fac, room1118, progCse, sem5, 'CS-5A', start, 'completed')
        )
      }
    }

    const buildRecordSpec = (
      studentId: string,
      sessionObj: any,
      sessionId: any,
      status: 'present' | 'late' | 'absent',
      dist: number
    ) => {
      const baseTime = new Date(sessionObj.startTime).getTime()
      const markedOffset = status === 'late' ? 53 * 60000 : status === 'absent' ? 60 * 60000 : 4 * 60000
      return {
        studentId,
        sessionId,
        subjectId: sessionObj.subjectId,
        facultyId: sessionObj.facultyId,
        status,
        markedAt: new Date(baseTime + markedOffset),
        distanceFromClassroom: status === 'absent' ? null : dist,
        gpsAccuracy: status === 'absent' ? null : 14,
        qrVerification: { verified: status !== 'absent', verifiedAt: status !== 'absent' ? new Date(baseTime) : undefined },
        verificationStatus: 'normal' as const,
        riskScore: 0,
        riskFlags: status === 'absent' ? ['SESSION_MISSED_SEED'] : [],
        correctionHistory: [],
      }
    }

    const planRecordsForSessions = (sessByCode: Map<string, { obj: any; id: any }>) => {
      const rows: any[] = []
      const add = (code: string, stuId: string | null, status: 'present' | 'late' | 'absent', dist = 18) => {
        if (!stuId) return
        const found = sessByCode.get(code)
        if (!found) return
        rows.push(buildRecordSpec(stuId, found.obj, found.id, status, dist))
      }

      // Abhinav: 6 attended (5 present, 1 late), 1 absent in recent CS-303 (~85.7% overall)
      add('ATT-SEED-HIST-05', abhinavId, 'present', 16)
      add('ATT-SEED-HIST-06', abhinavId, 'present', 20)
      add('ATT-SEED-HIST-07', abhinavId, 'late', 32)
      add('ATT-SEED-HIST-08', abhinavId, 'present', 14)
      add('ATT-SEED-HIST-09', abhinavId, 'absent')
      add('ATT-SEED-PAST-02', abhinavId, 'present', 24)
      add('ATT-SEED-PAST-01', abhinavId, 'present', 18)

      // Priya: early attendance then 3 consecutive absences (incl. Mondays) + 2 late arrivals
      add('ATT-SEED-HIST-05', priyaId, 'late', 40)
      add('ATT-SEED-HIST-06', priyaId, 'present', 22)
      add('ATT-SEED-HIST-07', priyaId, 'absent')
      add('ATT-SEED-HIST-08', priyaId, 'absent')
      add('ATT-SEED-HIST-09', priyaId, 'absent')
      add('ATT-SEED-PAST-02', priyaId, 'absent')
      add('ATT-SEED-PAST-01', priyaId, 'late', 42)

      // Sneha: Biotechnology BT-3A sessions
      add('ATT-SEED-HIST-10', snehaId, 'present', 12)
      add('ATT-SEED-HIST-11', snehaId, 'present', 15)

      // CS-5A (Sem 5 Sec A — 72 B.Tech CSE students): unique attendance percentage (29%..100%) per student
      if (process.env.NODE_ENV !== 'test') {
        BTCSE_STUDENTS.forEach((stu, idx) => {
          const stuId = userIdByErp.get(stu.erpId.toUpperCase()) || null
          if (!stuId) return
          // gcd(29, 72) === 1 => strictly unique target attendance count (29..100) for all 72 students
          const targetAttended = 29 + ((idx * 29 + 37) % 72)
          for (let sIdx = 0; sIdx < 100; sIdx++) {
            const code = `ATT-SEED-CS5A-${String(sIdx + 1).padStart(3, '0')}`
            // Spread absences evenly/deterministically across the 100 sessions
            const orderScore = (sIdx * 37 + idx * 13) % 100
            const isAttended = orderScore < targetAttended
            const st: 'present' | 'late' | 'absent' = !isAttended
              ? 'absent'
              : (sIdx + idx) % 11 === 0
              ? 'late'
              : 'present'
            add(code, stuId, st, st === 'late' ? 31 : 12 + (idx % 14))
          }
        })
      }

      return rows
    }

    if (isDbConnected()) {
      const count = await AttendanceSessionModel.countDocuments()
      if (count > 0) return

      const inserted = await AttendanceSessionModel.insertMany(sessionSpecs)
      const byCode = new Map<string, { obj: any; id: any }>()
      for (const doc of inserted) {
        byCode.set(doc.sessionCode, { obj: doc, id: doc._id })
      }

      const recs = planRecordsForSessions(byCode)
      if (recs.length > 0) {
        await AttendanceRecordModel.insertMany(recs)
      }

      const live = byCode.get('ATT-SEED-LIVE-04')
      if (live) {
        const seedRawTok = crypto.randomBytes(32).toString('base64url')
        await QRTokenModel.create({
          sessionId: live.id,
          tokenHash: sha256(seedRawTok),
          sequence: 1,
          expiresAt: new Date(now + 30000),
          consumedBy: [],
          status: 'active',
        })
      }

      const past1 = byCode.get('ATT-SEED-PAST-01')
      if (past1) {
        await attendanceEngine.recordAudit({
          actorId: ananyaId,
          sessionId: refId(past1.id),
          action: 'SESSION_ENDED',
          newValue: { status: 'completed' },
          reason: 'Completed lecture session with geofence + QR verification',
        })
      }
      return
    }

    // ─── In-Memory Fallback Seed ────────────────────────────────────────────────
    if (seededMemPhase3 || attendanceEngine.memStore.sessions.length > 0) return
    seededMemPhase3 = true

    const memSessions = sessionSpecs.map((spec) => {
      const id = `sess-${spec.sessionCode.toLowerCase()}`
      return {
        _id: id,
        id,
        ...spec,
        createdAt: spec.startTime,
        updatedAt: spec.endedAt || spec.startTime,
      }
    })
    attendanceEngine.memStore.sessions.push(...memSessions)

    const memByCode = new Map<string, { obj: any; id: any }>()
    for (const ms of memSessions) {
      memByCode.set(ms.sessionCode, { obj: ms, id: ms.id })
    }

    const memRecs = planRecordsForSessions(memByCode).map((r, idx) => ({
      _id: `rec-seed-${idx + 1}`,
      id: `rec-seed-${idx + 1}`,
      ...r,
    }))
    attendanceEngine.memStore.records.push(...memRecs)

    const past1Mem = memByCode.get('ATT-SEED-PAST-01')
    if (past1Mem) {
      await attendanceEngine.recordAudit({
        actorId: ananyaId,
        sessionId: past1Mem.id,
        action: 'SESSION_ENDED',
        newValue: { status: 'completed' },
        reason: 'Completed lecture session with geofence + QR verification',
      })
    }
  } catch (err: any) {
    console.warn('Phase 3 seed warning:', err.message)
  }
}
