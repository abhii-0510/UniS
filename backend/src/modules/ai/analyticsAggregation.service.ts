import { AttendanceSessionModel } from '../../models/AttendanceSession.model'
import { AttendanceRecordModel } from '../../models/AttendanceRecord.model'
import { AttendanceAnalyticsModel } from '../../models/AttendanceAnalytics.model'
import { DepartmentModel } from '../../models/Department.model'
import { ProgramModel } from '../../models/Program.model'
import { AcademicYearModel } from '../../models/AcademicYear.model'
import { SemesterModel } from '../../models/Semester.model'
import { SubjectModel } from '../../models/Subject.model'
import { EnrollmentModel } from '../../models/Enrollment.model'
import { TimetableEntryModel } from '../../models/TimetableEntry.model'
import { isDbConnected } from '../../config/db'
import { academicService, AppValidationError, refId } from '../../services/academicService'
import { attendanceEngine } from '../../services/attendanceEngine.service'
import { userService } from '../../services/userService'
import { reportingStore } from '../reporting/reporting.store'
import {
  ActorContext,
  AnalyticsFilters,
  DEFAULT_THRESHOLDS,
  InstitutionalThresholds,
  StudentAttendanceProfile,
  StudentSubjectStat,
} from './ai.types'

const WEEKDAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const TEACHING_WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// In-memory store additions for Phase 4 analytics snapshots & config
export const phase4Store = {
  thresholds: { ...DEFAULT_THRESHOLDS } as InstitutionalThresholds,
  analyticsSnapshots: [] as any[],
  riskPredictions: [] as any[],
  forecasts: [] as any[],
  insights: [] as any[],
  conversations: [] as any[],
  reports: [] as any[],
}

export function normalizeRole(role: string): 'admin' | 'faculty' | 'student' | 'other' {
  if (role === 'admin') return 'admin'
  if (role === 'faculty' || role === 'employee') return 'faculty'
  if (role === 'student') return 'student'
  return 'other'
}

function round1(val: number): number {
  return Number(val.toFixed(1))
}

function isCountedAsAttended(status: string): boolean {
  return status === 'present' || status === 'late' || status === 'excused'
}

/**
 * Estimates remaining classes from today until the active semester endDate
 * based on weekly timetable entries or subject weekly hours.
 */
function estimateRemainingClassesForSlots(
  timetableSlots: any[],
  semesterEndDate?: Date | string | null,
  fallbackWeeklyHours = 2
): number {
  const now = new Date()
  let end = semesterEndDate ? new Date(semesterEndDate) : new Date(now.getTime() + 42 * 86400000)
  if (Number.isNaN(end.getTime()) || end.getTime() <= now.getTime()) {
    return 0
  }
  // Cap horizon to at most 16 weeks cleanly
  const maxHorizon = new Date(now.getTime() + 112 * 86400000)
  if (end.getTime() > maxHorizon.getTime()) end = maxHorizon

  const daysRemaining = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86400000))
  const weeksRemaining = daysRemaining / 7

  if (timetableSlots.length > 0) {
    let count = 0
    const cur = new Date(now.getTime() + 86400000)
    while (cur.getTime() <= end.getTime()) {
      const wd = WEEKDAYS_FULL[cur.getDay()]
      count += timetableSlots.filter((t) => t.weekday === wd).length
      cur.setDate(cur.getDate() + 1)
    }
    return count
  }

  return Math.max(0, Math.round(weeksRemaining * fallbackWeeklyHours))
}

export const analyticsAggregationService = {
  getThresholds(): InstitutionalThresholds {
    return { ...phase4Store.thresholds }
  },

  updateThresholds(partial: Partial<InstitutionalThresholds>): InstitutionalThresholds {
    phase4Store.thresholds = {
      ...phase4Store.thresholds,
      ...partial,
    }
    return { ...phase4Store.thresholds }
  },

  /**
   * Loads the raw source-of-truth entities cleanly from MongoDB (if connected)
   * or hybrid memory store. Never fabricates missing rows.
   */
  async loadRawDataset() {
    const dbOnline = isDbConnected()
    const canCache = dbOnline && process.env.NODE_ENV !== 'test'

    if (canCache) {
      const cached = reportingStore.analyticsDataset
      if (cached && Date.now() <= cached.expiresAt) {
        return cached.value
      }
      if (reportingStore.analyticsInflight) {
        return reportingStore.analyticsInflight
      }
    }

    const fetchPromise = (async () => {
      const [
        depts,
        progs,
        years,
        semesters,
        subjects,
        enrollments,
        timetable,
        users,
        rawSessions,
        rawRecords,
      ] = await Promise.all([
        dbOnline ? DepartmentModel.find().lean() : academicService.listDepartments({}),
        dbOnline ? ProgramModel.find().lean() : academicService.listPrograms({}),
        dbOnline ? AcademicYearModel.find().lean() : academicService.listAcademicYears(),
        dbOnline ? SemesterModel.find().lean() : academicService.listSemesters({}),
        dbOnline ? SubjectModel.find().lean() : academicService.listSubjects({}),
        dbOnline ? EnrollmentModel.find({ status: 'active' }).lean() : academicService.listEnrollments({ status: 'active' }),
        dbOnline ? TimetableEntryModel.find({ status: 'active' }).lean() : academicService.listTimetable({ status: 'active' }),
        userService.getAllUsersRaw(),
        dbOnline
          ? AttendanceSessionModel.find().sort({ startTime: 1 }).lean()
          : Promise.resolve([...attendanceEngine.memStore.sessions]),
        dbOnline
          ? AttendanceRecordModel.find()
              .select('studentId sessionId subjectId facultyId status markedAt verificationStatus riskScore')
              .sort({ markedAt: 1 })
              .lean()
          : Promise.resolve([...attendanceEngine.memStore.records]),
      ])

      const includesSeedData = rawSessions.some((s: any) =>
        String(s.sessionCode || '').startsWith('ATT-SEED-')
      )

      const result = {
        dbOnline,
        dataSource: (dbOnline ? 'mongodb' : 'hybrid-memory-store') as 'mongodb' | 'hybrid-memory-store',
        includesSeedData,
        depts,
        progs,
        years,
        semesters,
        subjects,
        enrollments,
        timetable,
        users,
        rawSessions,
        rawRecords,
      }

      if (canCache) {
        reportingStore.analyticsDataset = { value: result, expiresAt: Date.now() + 8000 }
      }
      return result
    })()

    if (canCache) {
      reportingStore.analyticsInflight = fetchPromise
      try {
        return await fetchPromise
      } finally {
        if (reportingStore.analyticsInflight === fetchPromise) {
          reportingStore.analyticsInflight = null
        }
      }
    }

    return fetchPromise
  },

  /**
   * Determines authorized subject/session scope strictly from ActorContext.
   */
  async buildAuthorizedContext(actor: ActorContext, filters: AnalyticsFilters = {}) {
    const dataset = await this.loadRawDataset()
    const role = normalizeRole(actor.role)

    if (role === 'other') {
      throw new AppValidationError('Unauthorized role for analytics access.', 403)
    }

    const deptMap = new Map<string, any>(dataset.depts.map((d: any) => [refId(d), d]))
    const progMap = new Map<string, any>(dataset.progs.map((p: any) => [refId(p), p]))
    const semMap = new Map<string, any>(dataset.semesters.map((s: any) => [refId(s), s]))
    const subMap = new Map<string, any>(dataset.subjects.map((s: any) => [refId(s), s]))
    const userMap = new Map<string, any>(dataset.users.map((u: any) => [refId(u), u]))

    // Determine permitted subjects/enrollments by role
    let facultySubjectIds: Set<string> | null = null
    if (role === 'faculty') {
      const assignedIds = new Set<string>()
      for (const s of dataset.subjects) {
        if (refId(s.assignedFaculty) === actor.userId) assignedIds.add(refId(s))
      }
      for (const t of dataset.timetable) {
        if (refId(t.faculty) === actor.userId) assignedIds.add(refId(t.subject))
      }
      facultySubjectIds = assignedIds

      // Prevent faculty from querying specific subjects or departments outside assignment
      if (filters.subjectId && !facultySubjectIds.has(filters.subjectId)) {
        throw new AppValidationError('Forbidden: Faculty cannot query analytics for unassigned subjects.', 403)
      }
      if (filters.departmentId) {
        const hasDeptSubject = Array.from(facultySubjectIds).some(
          (sid) => refId(subMap.get(sid)?.department) === filters.departmentId
        )
        if (!hasDeptSubject && facultySubjectIds.size > 0) {
          throw new AppValidationError('Forbidden: Faculty cannot query analytics for unrelated departments.', 403)
        }
      }
    }

    // Filter sessions according to permissions and user filters
    let sessions = dataset.rawSessions.filter((s: any) => {
      // Only completed sessions represent finalized conducted classes for overall rates,
      // though explicit records on active sessions can exist; exclude cancelled sessions.
      if (s.status === 'cancelled') return false
      const subId = refId(s.subjectId)
      const sub = subMap.get(subId)
      const prog = progMap.get(refId(s.programId))
      const sem = semMap.get(refId(s.semesterId))
      const deptId = refId(sub?.department || prog?.department)

      if (role === 'faculty') {
        const isFacultySession = refId(s.facultyId) === actor.userId || facultySubjectIds?.has(subId)
        if (!isFacultySession) return false
      }

      if (filters.academicYearId && refId(sem?.academicYear) !== filters.academicYearId) return false
      if (filters.semesterId && refId(s.semesterId) !== filters.semesterId) return false
      if (filters.programId && refId(s.programId) !== filters.programId) return false
      if (filters.departmentId && deptId !== filters.departmentId) return false
      if (filters.subjectId && subId !== filters.subjectId) return false
      if (filters.section && String(s.section).toUpperCase() !== filters.section.toUpperCase()) return false

      const startTs = new Date(s.startTime).getTime()
      if (filters.from && startTs < new Date(filters.from).getTime()) return false
      if (filters.to && startTs > new Date(filters.to).getTime() + 86400000) return false

      return true
    })

    // Sort sessions chronologically
    sessions = [...sessions].sort(
      (a: any, b: any) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    )

    // Filter enrollments according to scope
    let enrollments = dataset.enrollments.filter((e: any) => {
      if (role === 'student' && refId(e.student) !== actor.userId) return false
      const prog = progMap.get(refId(e.program))
      const deptId = refId(prog?.department)
      if (filters.academicYearId && refId(e.academicYear) !== filters.academicYearId) return false
      if (filters.semesterId && refId(e.semester) !== filters.semesterId) return false
      if (filters.programId && refId(e.program) !== filters.programId) return false
      if (filters.departmentId && deptId !== filters.departmentId) return false
      if (filters.section && String(e.section).toUpperCase() !== filters.section.toUpperCase()) return false
      return true
    })

    if (role === 'faculty') {
      // Only retain enrollments whose program/semester/section overlaps faculty's subjects or sessions
      const allowedCombos = new Set<string>()
      for (const s of sessions) {
        allowedCombos.add(`${refId(s.programId)}|${refId(s.semesterId)}|${String(s.section).toUpperCase()}`)
      }
      for (const t of dataset.timetable) {
        if (refId(t.faculty) === actor.userId || facultySubjectIds?.has(refId(t.subject))) {
          allowedCombos.add(`${refId(t.program)}|${refId(t.semester)}|${String(t.section).toUpperCase()}`)
        }
      }
      enrollments = enrollments.filter((e: any) =>
        allowedCombos.has(`${refId(e.program)}|${refId(e.semester)}|${String(e.section).toUpperCase()}`)
      )
    }

    // Build per-(sessionId, studentId) fast lookup of actual AttendanceRecords
    const recordMap = new Map<string, any>()
    for (const r of dataset.rawRecords) {
      if (r.status === 'rejected' || r.status === 'pending') continue
      recordMap.set(`${refId(r.sessionId)}|${refId(r.studentId)}`, r)
    }

    // Build StudentAttendanceProfile list from real completed sessions & explicit records
    const completedSessions = sessions.filter((s: any) => s.status === 'completed')
    const profiles: StudentAttendanceProfile[] = []

    for (const enr of enrollments) {
      const stu = userMap.get(refId(enr.student))
      if (!stu || stu.role !== 'student') continue
      const studentId = refId(stu)
      const progId = refId(enr.program)
      const semId = refId(enr.semester)
      const ayId = refId(enr.academicYear)
      const prog = progMap.get(progId)
      const sem = semMap.get(semId)
      const deptId = refId(prog?.department)
      const dept = deptMap.get(deptId)
      const section = String(enr.section || '').toUpperCase()

      // Subjects relevant to student's program/semester (and constrained by faculty/filters)
      const candidateSubjects = dataset.subjects.filter((sub: any) => {
        if (refId(sub.program) !== progId || refId(sub.semester) !== semId) return false
        if (role === 'faculty' && !facultySubjectIds?.has(refId(sub))) return false
        if (filters.subjectId && refId(sub) !== filters.subjectId) return false
        return true
      })

      const timeline: StudentAttendanceProfile['chronologicalTimeline'] = []
      const subjectBreakdown: StudentSubjectStat[] = []

      for (const sub of candidateSubjects) {
        const subId = refId(sub)
        const subDept = deptMap.get(refId(sub.department)) || dept

        // Conducted completed sessions for this subject + student's section + explicit record override
        const subSessions = completedSessions.filter((sess: any) => {
          if (refId(sess.subjectId) !== subId) return false
          const rec = recordMap.get(`${refId(sess)}|${studentId}`)
          if (rec) return true
          return (
            refId(sess.programId) === progId &&
            refId(sess.semesterId) === semId &&
            String(sess.section).toUpperCase() === section
          )
        })

        // Also check active/paused sessions where the student ALREADY submitted a valid record
        const activeMarked = sessions.filter((sess: any) => {
          if (sess.status === 'completed') return false
          if (refId(sess.subjectId) !== subId) return false
          return recordMap.has(`${refId(sess)}|${studentId}`)
        })

        const mergedSubSessions = [...subSessions, ...activeMarked].sort(
          (a: any, b: any) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
        )

        const subTimeline: StudentSubjectStat['sessionsTimeline'] = []
        let subPresent = 0
        let subLate = 0
        let subExcused = 0
        let subMissed = 0

        for (const sess of mergedSubSessions) {
          const sessId = refId(sess)
          const rec = recordMap.get(`${sessId}|${studentId}`)
          const rawStatus = rec?.status || 'absent'
          const normStatus: 'present' | 'late' | 'excused' | 'absent' =
            rawStatus === 'present' || rawStatus === 'late' || rawStatus === 'excused'
              ? rawStatus
              : 'absent'

          if (normStatus === 'present') subPresent++
          else if (normStatus === 'late') subLate++
          else if (normStatus === 'excused') subExcused++
          else subMissed++

          const dt = new Date(sess.startTime)
          const weekday = WEEKDAYS_FULL[dt.getDay()]
          const item = {
            sessionId: sessId,
            sessionCode: sess.sessionCode || sessId,
            date: dt.toISOString(),
            weekday,
            status: normStatus,
            lateArrived: normStatus === 'late',
          }
          subTimeline.push(item)
          timeline.push({
            sessionId: sessId,
            sessionCode: item.sessionCode,
            subjectId: subId,
            subjectCode: sub.code || subId,
            subjectName: sub.name || 'Subject',
            date: item.date,
            weekday,
            status: normStatus,
          })
        }

        const subConducted = subTimeline.length
        const subAttended = subPresent + subLate + subExcused
        const subPct = subConducted > 0 ? round1((subAttended / subConducted) * 100) : 100

        // Recent vs prior window in this subject
        let subRecentPct: number | null = null
        let subTrendDelta: number | null = null
        if (subTimeline.length >= 2) {
          const splitIdx = Math.max(1, Math.floor(subTimeline.length / 2))
          const priorSlice = subTimeline.slice(0, splitIdx)
          const recentSlice = subTimeline.slice(splitIdx)
          const priorAtt = priorSlice.filter((x) => isCountedAsAttended(x.status)).length
          const recAtt = recentSlice.filter((x) => isCountedAsAttended(x.status)).length
          const priorRate = (priorAtt / priorSlice.length) * 100
          subRecentPct = round1((recAtt / recentSlice.length) * 100)
          subTrendDelta = round1(subRecentPct - priorRate)
        }

        // Consecutive absences (trailing & max)
        let curConsec = 0
        let maxConsec = 0
        let trailingConsec = 0
        for (const item of subTimeline) {
          if (!isCountedAsAttended(item.status)) {
            curConsec++
            if (curConsec > maxConsec) maxConsec = curConsec
          } else {
            curConsec = 0
          }
        }
        trailingConsec = curConsec

        // Remaining classes estimated from timetable + semester endDate
        const slots = dataset.timetable.filter(
          (t: any) =>
            refId(t.subject) === subId &&
            refId(t.program) === progId &&
            refId(t.semester) === semId &&
            String(t.section).toUpperCase() === section
        )
        const remainingClasses = estimateRemainingClassesForSlots(
          slots,
          sem?.endDate,
          Math.max(1, (sub.weeklyLectureHours || 2) + (sub.practicalHours ? 1 : 0))
        )

        subjectBreakdown.push({
          subjectId: subId,
          subjectCode: sub.code || subId,
          subjectName: sub.name || 'Subject',
          departmentId: refId(subDept) || deptId,
          departmentName: subDept?.name || dept?.name || 'Department',
          programId: progId,
          semesterId: semId,
          conductedClasses: subConducted,
          attendedClasses: subAttended,
          presentCount: subPresent,
          lateCount: subLate,
          excusedCount: subExcused,
          missedClasses: subMissed,
          attendancePercentage: subConducted > 0 ? subPct : 0,
          recentAttendancePercentage: subRecentPct,
          trendDelta: subTrendDelta,
          remainingClasses,
          consecutiveAbsences: trailingConsec,
          maxConsecutiveAbsences: maxConsec,
          sessionsTimeline: subTimeline,
        })
      }

      // Sort full student timeline chronologically
      timeline.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

      const conductedClasses = timeline.length
      const presentCount = timeline.filter((t) => t.status === 'present').length
      const lateCount = timeline.filter((t) => t.status === 'late').length
      const excusedCount = timeline.filter((t) => t.status === 'excused').length
      const attendedClasses = presentCount + lateCount + excusedCount
      const missedClasses = timeline.filter((t) => t.status === 'absent').length
      const currentAttendance = conductedClasses > 0 ? round1((attendedClasses / conductedClasses) * 100) : 0

      let recentAttendance: number | null = null
      let priorAttendance: number | null = null
      let trendDelta: number | null = null
      if (conductedClasses >= 2) {
        const recentWindow = Math.min(5, Math.max(1, Math.ceil(conductedClasses / 2)))
        const priorSlice = timeline.slice(0, conductedClasses - recentWindow)
        const recentSlice = timeline.slice(conductedClasses - recentWindow)
        recentAttendance = round1(
          (recentSlice.filter((x) => isCountedAsAttended(x.status)).length / recentSlice.length) * 100
        )
        if (priorSlice.length > 0) {
          priorAttendance = round1(
            (priorSlice.filter((x) => isCountedAsAttended(x.status)).length / priorSlice.length) * 100
          )
          trendDelta = round1(recentAttendance - priorAttendance)
        }
      }

      // Trailing & max consecutive absences across overall student timeline
      let streak = 0
      let maxStreak = 0
      let flipFlops = 0
      for (let i = 0; i < timeline.length; i++) {
        const ok = isCountedAsAttended(timeline[i].status)
        if (!ok) {
          streak++
          if (streak > maxStreak) maxStreak = streak
        } else {
          streak = 0
        }
        if (i > 0 && isCountedAsAttended(timeline[i - 1].status) !== ok) {
          flipFlops++
        }
      }

      const consistencyScore =
        conductedClasses >= 2
          ? Math.max(0, Math.min(100, Math.round(100 - (flipFlops / Math.max(1, conductedClasses - 1)) * 60 - maxStreak * 8)))
          : 100

      const remainingScheduledClasses = subjectBreakdown.reduce((sum, s) => sum + s.remainingClasses, 0)

      profiles.push({
        studentId,
        studentName: stu.name || 'Student',
        erpId: stu.erpId || '',
        email: stu.email || '',
        departmentId: deptId,
        departmentName: dept?.name || stu.department || 'Department',
        programId: progId,
        programName: prog?.name || 'Program',
        programCode: prog?.code || '',
        semesterId: semId,
        semesterName: sem?.name || '',
        academicYearId: ayId,
        section,
        conductedClasses,
        attendedClasses,
        presentCount,
        lateCount,
        excusedCount,
        missedClasses,
        currentAttendance,
        recentAttendance,
        priorAttendance,
        trendDelta,
        consecutiveAbsences: streak,
        maxConsecutiveAbsences: maxStreak,
        consistencyScore,
        remainingScheduledClasses,
        subjectBreakdown,
        chronologicalTimeline: timeline,
      })
    }

    return {
      role,
      actor,
      dataset,
      sessions,
      completedSessions,
      enrollments,
      profiles,
      facultySubjectIds,
      deptMap,
      progMap,
      semMap,
      subMap,
      userMap,
    }
  },

  /**
   * Computes aggregated Department comparisons, Program breakdown, Subject analysis,
   * Weekly/Monthly/Daily trends, Historical vs Predicted series, and Overview KPIs.
   */
  async computeAggregates(actor: ActorContext, filters: AnalyticsFilters = {}) {
    const ctx = await this.buildAuthorizedContext(actor, filters)
    const { profiles, completedSessions, dataset, deptMap, progMap, subMap } = ctx

    const activeProfiles = profiles.filter((p) => p.conductedClasses > 0)
    const totalStudentsAnalyzed = profiles.length
    const avgAttendance =
      activeProfiles.length > 0
        ? round1(activeProfiles.reduce((s, p) => s + p.currentAttendance, 0) / activeProfiles.length)
        : 0

    // Weekly (Mon..Sat) turnout derived directly from completed sessions & records
    const weekdayBuckets: Record<string, { attended: number; total: number }> = {}
    for (const wd of TEACHING_WEEKDAYS) weekdayBuckets[wd] = { attended: 0, total: 0 }

    const dateBuckets = new Map<string, { attended: number; total: number; late: number }>()
    const monthBuckets = new Map<string, { attended: number; total: number }>()

    for (const p of profiles) {
      for (const item of p.chronologicalTimeline) {
        const dt = new Date(item.date)
        const dayKey = dt.toISOString().slice(0, 10)
        const monthKey = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`
        const isAtt = isCountedAsAttended(item.status)

        if (!weekdayBuckets[item.weekday]) weekdayBuckets[item.weekday] = { attended: 0, total: 0 }
        weekdayBuckets[item.weekday].total += 1
        if (isAtt) weekdayBuckets[item.weekday].attended += 1

        if (!dateBuckets.has(dayKey)) dateBuckets.set(dayKey, { attended: 0, total: 0, late: 0 })
        const dbk = dateBuckets.get(dayKey)!
        dbk.total += 1
        if (isAtt) dbk.attended += 1
        if (item.status === 'late') dbk.late += 1

        if (!monthBuckets.has(monthKey)) monthBuckets.set(monthKey, { attended: 0, total: 0 })
        const mbk = monthBuckets.get(monthKey)!
        mbk.total += 1
        if (isAtt) mbk.attended += 1
      }
    }

    const weeklyPatterns = TEACHING_WEEKDAYS.map((weekday) => {
      const b = weekdayBuckets[weekday]
      return {
        weekday,
        shortDay: weekday.slice(0, 3),
        conductedInstances: b.total,
        attendedInstances: b.attended,
        attendanceRate: b.total > 0 ? round1((b.attended / b.total) * 100) : null,
      }
    })

    const dailyTrends = Array.from(dateBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, b]) => ({
        date,
        label: date.slice(5),
        attended: b.attended,
        total: b.total,
        late: b.late,
        attendanceRate: b.total > 0 ? round1((b.attended / b.total) * 100) : 0,
      }))

    const monthlyTrends = Array.from(monthBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, b]) => ({
        month,
        attended: b.attended,
        total: b.total,
        attendanceRate: b.total > 0 ? round1((b.attended / b.total) * 100) : 0,
      }))

    // Department comparison (including early-vs-recent delta for improvement ranking)
    const deptGroups = new Map<string, StudentAttendanceProfile[]>()
    for (const p of profiles) {
      if (!deptGroups.has(p.departmentId)) deptGroups.set(p.departmentId, [])
      deptGroups.get(p.departmentId)!.push(p)
    }

    const departments = Array.from(deptGroups.entries()).map(([deptId, list]) => {
      const dept = deptMap.get(deptId)
      const withData = list.filter((p) => p.conductedClasses > 0)
      const totalAtt = list.reduce((s, p) => s + p.attendedClasses, 0)
      const totalCond = list.reduce((s, p) => s + p.conductedClasses, 0)
      const averageAttendance = totalCond > 0 ? round1((totalAtt / totalCond) * 100) : null
      const trendDeltas = withData.map((p) => p.trendDelta).filter((d): d is number => d !== null)
      const avgImprovementDelta =
        trendDeltas.length > 0 ? round1(trendDeltas.reduce((a, b) => a + b, 0) / trendDeltas.length) : 0
      const belowThresholdCount = withData.filter(
        (p) => p.currentAttendance < phase4Store.thresholds.requiredPercentage
      ).length

      return {
        departmentId: deptId,
        code: dept?.code || deptId.toUpperCase(),
        name: dept?.name || list[0]?.departmentName || 'Department',
        totalStudents: list.length,
        analyzedStudents: withData.length,
        conductedInstances: totalCond,
        averageAttendance,
        avgImprovementDelta,
        belowThresholdCount,
      }
    })

    // Include visible empty departments for admin overview transparency when unfiltered
    if (ctx.role === 'admin' && !filters.departmentId) {
      for (const d of dataset.depts) {
        const did = refId(d)
        if (!deptGroups.has(did)) {
          departments.push({
            departmentId: did,
            code: d.code,
            name: d.name,
            totalStudents: 0,
            analyzedStudents: 0,
            conductedInstances: 0,
            averageAttendance: null,
            avgImprovementDelta: 0,
            belowThresholdCount: 0,
          })
        }
      }
    }

    // Program breakdown
    const progGroups = new Map<string, StudentAttendanceProfile[]>()
    for (const p of profiles) {
      if (!progGroups.has(p.programId)) progGroups.set(p.programId, [])
      progGroups.get(p.programId)!.push(p)
    }

    const programs = Array.from(progGroups.entries()).map(([programId, list]) => {
      const prog = progMap.get(programId)
      const totalAtt = list.reduce((s, p) => s + p.attendedClasses, 0)
      const totalCond = list.reduce((s, p) => s + p.conductedClasses, 0)
      return {
        programId,
        code: prog?.code || list[0]?.programCode || programId,
        name: prog?.name || list[0]?.programName || 'Program',
        departmentName: list[0]?.departmentName || '',
        totalStudents: list.length,
        conductedInstances: totalCond,
        averageAttendance: totalCond > 0 ? round1((totalAtt / totalCond) * 100) : null,
      }
    })

    // Subject analysis aggregated across enrolled student profiles
    const subAgg = new Map<
      string,
      {
        subjectId: string
        code: string
        name: string
        departmentName: string
        attended: number
        conducted: number
        late: number
        missed: number
        studentCount: number
        atRiskStudents: number
        trendDeltas: number[]
      }
    >()

    for (const p of profiles) {
      for (const s of p.subjectBreakdown) {
        if (!subAgg.has(s.subjectId)) {
          const meta = subMap.get(s.subjectId)
          subAgg.set(s.subjectId, {
            subjectId: s.subjectId,
            code: meta?.code || s.subjectCode,
            name: meta?.name || s.subjectName,
            departmentName: s.departmentName,
            attended: 0,
            conducted: 0,
            late: 0,
            missed: 0,
            studentCount: 0,
            atRiskStudents: 0,
            trendDeltas: [],
          })
        }
        const agg = subAgg.get(s.subjectId)!
        agg.attended += s.attendedClasses
        agg.conducted += s.conductedClasses
        agg.late += s.lateCount
        agg.missed += s.missedClasses
        if (s.conductedClasses > 0) {
          agg.studentCount += 1
          if (s.attendancePercentage < phase4Store.thresholds.requiredPercentage) {
            agg.atRiskStudents += 1
          }
        }
        if (s.trendDelta !== null) agg.trendDeltas.push(s.trendDelta)
      }
    }

    const subjects = Array.from(subAgg.values())
      .map((s) => {
        const avg = s.conducted > 0 ? round1((s.attended / s.conducted) * 100) : null
        const avgDelta =
          s.trendDeltas.length > 0
            ? round1(s.trendDeltas.reduce((a, b) => a + b, 0) / s.trendDeltas.length)
            : 0
        return {
          subjectId: s.subjectId,
          code: s.code,
          name: s.name,
          departmentName: s.departmentName,
          studentCount: s.studentCount,
          conductedInstances: s.conducted,
          attendedInstances: s.attended,
          lateInstances: s.late,
          missedInstances: s.missed,
          averageAttendance: avg,
          trendDelta: avgDelta,
          atRiskStudents: s.atRiskStudents,
        }
      })
      .sort((a, b) => (a.averageAttendance ?? 999) - (b.averageAttendance ?? 999))

    // Historical vs Predicted trajectory (built from real dailyBuckets + linear trend projection for next 2 points)
    const historicalVsPredicted: Array<{
      label: string
      actual: number | null
      predicted: number | null
      isProjected: boolean
    }> = dailyTrends.map((d, idx) => {
      // One-step baseline prediction on historical points (moving average from prior points)
      let baselinePred: number | null = d.attendanceRate
      if (idx > 0) {
        const prev = dailyTrends.slice(0, idx)
        baselinePred = round1(prev.reduce((s, x) => s + x.attendanceRate, 0) / prev.length)
      }
      return {
        label: d.label,
        actual: d.attendanceRate,
        predicted: baselinePred,
        isProjected: false,
      }
    })

    if (dailyTrends.length >= 2) {
      const recent = dailyTrends.slice(-Math.min(5, dailyTrends.length))
      const firstHalf = recent.slice(0, Math.ceil(recent.length / 2))
      const secondHalf = recent.slice(Math.ceil(recent.length / 2))
      const firstAvg = firstHalf.reduce((s, x) => s + x.attendanceRate, 0) / firstHalf.length
      const secondAvg =
        secondHalf.length > 0
          ? secondHalf.reduce((s, x) => s + x.attendanceRate, 0) / secondHalf.length
          : firstAvg
      const stepDelta = round1((secondAvg - firstAvg) * 0.5)
      const lastVal = dailyTrends[dailyTrends.length - 1].attendanceRate
      const p1 = Math.max(0, Math.min(100, round1(lastVal + stepDelta)))
      const p2 = Math.max(0, Math.min(100, round1(p1 + stepDelta * 0.7)))
      historicalVsPredicted.push(
        { label: 'Next +1w (Proj)', actual: null, predicted: p1, isProjected: true },
        { label: 'Next +2w (Proj)', actual: null, predicted: p2, isProjected: true }
      )
    }

    return {
      ctx,
      totalStudentsAnalyzed,
      studentsWithDataCount: activeProfiles.length,
      totalConductedSessions: completedSessions.length,
      averageAttendance: avgAttendance,
      weeklyPatterns,
      dailyTrends,
      monthlyTrends,
      departments,
      programs,
      subjects,
      historicalVsPredicted,
      dataSource: dataset.dataSource,
      includesSeedData: dataset.includesSeedData,
    }
  },

  async persistAnalyticsSnapshot(params: {
    filters: AnalyticsFilters
    totalStudents: number
    averageAttendance: number
    riskDistribution: { low: number; moderate: number; high: number; critical: number }
  }) {
    const doc = {
      academicYearId: params.filters.academicYearId || null,
      semesterId: params.filters.semesterId || null,
      departmentId: params.filters.departmentId || null,
      programId: params.filters.programId || null,
      subjectId: params.filters.subjectId || null,
      totalStudents: params.totalStudents,
      averageAttendance: params.averageAttendance,
      riskDistribution: params.riskDistribution,
      generatedAt: new Date(),
    }

    if (isDbConnected()) {
      try {
        await AttendanceAnalyticsModel.create(doc)
        return doc
      } catch (_e) {}
    }
    phase4Store.analyticsSnapshots.unshift(doc)
    if (phase4Store.analyticsSnapshots.length > 50) phase4Store.analyticsSnapshots.length = 50
    return doc
  },
}
