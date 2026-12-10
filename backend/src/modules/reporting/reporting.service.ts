import { v4 as uuidv4 } from 'uuid'
import { ReportConfigurationModel, ReportConfigScope, ReportScheduleFrequency } from '../../models/ReportConfiguration.model'
import { GeneratedReportModel, GeneratedReportScope, ReportExportFormat } from '../../models/GeneratedReport.model'
import { isDbConnected } from '../../config/db'
import { academicService, AppValidationError, refId } from '../../services/academicService'
import { attendanceEngine } from '../../services/attendanceEngine.service'
import { analyticsAggregationService } from '../ai/analyticsAggregation.service'
import { riskPredictionService } from '../ai/riskPrediction.service'
import { absenteeismDetectionService } from '../ai/absenteeismDetection.service'
import { correctionRequestService } from '../notifications/correctionRequest.service'
import { GuardianStudentLinkModel } from '../../models/GuardianStudentLink.model'
import { guardianStore } from '../guardian/guardian.store'
import { systemConfigService } from '../adminOps/systemConfig.service'
import { auditService } from '../audit/audit.service'
import { getReportCache, reportingStore, setReportCache } from './reporting.store'

export interface ReportFilterParams {
  academicYearId?: string
  semesterId?: string
  departmentId?: string
  programId?: string
  section?: string
  subjectId?: string
  facultyId?: string
  studentId?: string
  from?: string
  to?: string
  status?: 'present' | 'late' | 'absent' | 'excused' | ''
  search?: string
  sortBy?: 'name' | 'percentage' | 'conducted' | 'absent' | 'riskScore'
  sortOrder?: 'asc' | 'desc'
  page?: number
  limit?: number
}

function round1(n: number): number {
  return Number(n.toFixed(1))
}

function normalizeRole(role: string): 'admin' | 'faculty' | 'student' | 'guardian' | 'other' {
  if (role === 'admin') return 'admin'
  if (role === 'faculty' || role === 'employee') return 'faculty'
  if (role === 'student') return 'student'
  if (role === 'guardian') return 'guardian'
  return 'other'
}

export function computeEligibilityStatus(pct: number | null, threshold: number) {
  if (pct === null) {
    return { status: 'Insufficient Data', tone: 'neutral', eligible: true }
  }
  if (pct >= threshold) {
    return { status: 'Eligible', tone: 'emerald', eligible: true }
  }
  if (pct >= threshold - 10) {
    return { status: 'Borderline Warning', tone: 'amber', eligible: false }
  }
  return { status: 'Shortage Risk', tone: 'rose', eligible: false }
}

async function isGuardianAuthorizedForStudent(guardianUserId: string, studentId: string): Promise<boolean> {
  const cfg = await systemConfigService.getConfig()
  if (!cfg.guardianPortalEnabled) return false

  if (isDbConnected()) {
    const link = await GuardianStudentLinkModel.findOne({
      guardianUserId,
      studentId,
      status: 'active',
    }).lean()
    if (!link) return false
    if (cfg.requireStudentConsentForGuardian && (link as any).studentConsent !== 'granted') return false
    if (cfg.requireAdminApprovalForGuardian && !(link as any).adminAuthorized) return false
    return true
  }

  const link = guardianStore.links.find(
    (l) => l.guardianUserId === guardianUserId && l.studentId === studentId && l.status === 'active'
  )
  if (!link) return false
  if (cfg.requireStudentConsentForGuardian && link.studentConsent !== 'granted') return false
  if (cfg.requireAdminApprovalForGuardian && !link.adminAuthorized) return false
  return true
}

export const reportingService = {
  async getAttendanceReport(
    actor: { userId: string; role: string; name?: string },
    filters: ReportFilterParams = {}
  ) {
    const role = normalizeRole(actor.role)
    if (role === 'other') {
      throw new AppValidationError('Unauthorized role for attendance reporting.', 403)
    }

    if (role === 'guardian') {
      throw new AppValidationError(
        'Forbidden: Guardians must query specific linked student endpoints via the Guardian Portal.',
        403
      )
    }

    if (role === 'student' && filters.studentId && filters.studentId !== actor.userId) {
      throw new AppValidationError('Forbidden: Students can only access their own attendance report.', 403)
    }

    if (role === 'faculty' && filters.facultyId && filters.facultyId !== actor.userId) {
      throw new AppValidationError('Forbidden: Faculty cannot access another instructor report.', 403)
    }

    if (role === 'student' && (filters.facultyId || filters.departmentId)) {
      throw new AppValidationError('Forbidden: Students cannot query faculty or department reports.', 403)
    }

    const cacheKey = `rep:${actor.userId}:${role}:${JSON.stringify(filters)}`
    const cached = getReportCache(cacheKey)
    if (cached) return cached

    const sysConfig = await systemConfigService.getConfig()
    const threshold = sysConfig.attendanceMinThreshold || analyticsAggregationService.getThresholds().requiredPercentage || 75

    // Validate query dates cleanly
    if (filters.from && Number.isNaN(new Date(filters.from).getTime())) {
      throw new AppValidationError('Invalid "from" date filter.', 400)
    }
    if (filters.to && Number.isNaN(new Date(filters.to).getTime())) {
      throw new AppValidationError('Invalid "to" date filter.', 400)
    }

    const aiFilters = {
      academicYearId: filters.academicYearId,
      semesterId: filters.semesterId,
      departmentId: filters.departmentId,
      programId: filters.programId,
      section: filters.section,
      subjectId: filters.subjectId,
      from: filters.from,
      to: filters.to,
    }

    const [aggregates, authCtx, classrooms, riskRes, patternRes, allCorrections] = await Promise.all([
      analyticsAggregationService.computeAggregates(actor, aiFilters),
      analyticsAggregationService.buildAuthorizedContext(actor, aiFilters),
      academicService.listClassrooms({}),
      riskPredictionService.listRiskStudents(actor, aiFilters),
      absenteeismDetectionService.detectPatterns(actor, aiFilters),
      correctionRequestService.listRequests(actor).catch(() => []),
    ])

    const dataset = authCtx.dataset
    let sessions = authCtx.sessions
    if (filters.facultyId) {
      sessions = sessions.filter((s: any) => refId(s.facultyId) === filters.facultyId)
    }

    // Build real record stats across filtered sessions (with optional status filter)
    const sessionIds = new Set(sessions.map((s: any) => refId(s)))
    const statusMap = { present: 0, late: 0, absent: 0, excused: 0 }
    const allowedStudentIds = new Set(authCtx.profiles.map((p) => p.studentId))

    const filteredRecordRows: any[] = []
    const userMap = authCtx.userMap
    const subMap = authCtx.subMap
    const sessionMap = new Map<string, any>(sessions.map((s: any) => [refId(s), s]))
    const recordedKeys = new Set<string>()

    for (const r of dataset.rawRecords) {
      const sid = refId(r.sessionId)
      const stuId = refId(r.studentId)
      if (!sessionIds.has(sid)) continue
      if (role !== 'admin' && !allowedStudentIds.has(stuId) && stuId !== actor.userId) continue
      if (filters.studentId && stuId !== filters.studentId) continue
      if (r.status === 'rejected' || r.status === 'pending') continue

      recordedKeys.add(`${sid}|${stuId}`)
      if (r.status === 'present') statusMap.present += 1
      else if (r.status === 'late') statusMap.late += 1
      else if (r.status === 'absent') statusMap.absent += 1
      else if (r.status === 'excused') statusMap.excused += 1

      if (!filters.status || r.status === filters.status) {
        const sess = sessionMap.get(sid)
        const sub = subMap.get(refId(r.subjectId))
        const stu = userMap.get(stuId)
        filteredRecordRows.push({
          id: refId(r),
          sessionId: sid,
          sessionCode: sess?.sessionCode || sid,
          date: r.markedAt || sess?.startTime,
          studentId: stuId,
          studentName: stu?.name || 'Student',
          erpId: stu?.erpId || '',
          subjectId: refId(r.subjectId),
          subjectCode: sub?.code || '',
          subjectName: sub?.name || 'Subject',
          section: sess?.section || '',
          status: r.status,
          distanceMeters: r.distanceFromClassroom ?? null,
          riskScore: r.riskScore ?? 0,
        })
      }
    }

    // Account for implicit absences on completed sessions where no explicit record exists
    for (const prof of authCtx.profiles) {
      if (filters.studentId && prof.studentId !== filters.studentId) continue
      for (const item of prof.chronologicalTimeline) {
        const key = `${item.sessionId}|${prof.studentId}`
        if (!recordedKeys.has(key) && item.status === 'absent') {
          statusMap.absent += 1
          if (!filters.status || filters.status === 'absent') {
            const sub = subMap.get(item.subjectId)
            const stu = userMap.get(prof.studentId)
            filteredRecordRows.push({
              id: `abs-${item.sessionId}-${prof.studentId}`,
              sessionId: item.sessionId,
              sessionCode: sessionMap.get(item.sessionId)?.sessionCode || item.sessionId,
              date: item.date,
              studentId: prof.studentId,
              studentName: stu?.name || prof.studentName,
              erpId: stu?.erpId || prof.erpId,
              subjectId: item.subjectId,
              subjectCode: sub?.code || item.subjectCode,
              subjectName: sub?.name || item.subjectName,
              section: prof.section,
              status: 'absent',
              distanceMeters: null,
              riskScore: 0,
            })
          }
        }
      }
    }

    const totalInstances = statusMap.present + statusMap.late + statusMap.absent + statusMap.excused
    const attendedTotal = statusMap.present + statusMap.late + statusMap.excused

    // Student rows for comparison/table (with search, sorting, pagination)
    const semMap = authCtx.semMap
    const riskByStu = new Map<string, any>(riskRes.students.map((rs: any) => [rs.studentId, rs]))
    let studentRows = authCtx.profiles
      .filter((p) => !filters.studentId || p.studentId === filters.studentId)
      .map((p) => {
        const rs = riskByStu.get(p.studentId)
        const eligibility = computeEligibilityStatus(p.conductedClasses > 0 ? p.currentAttendance : null, threshold)
        const semMeta = semMap.get(p.semesterId)
        const absentExplicitOrImplicit = Math.max(0, p.conductedClasses - p.attendedClasses)
        return {
          studentId: p.studentId,
          name: p.studentName,
          erpId: p.erpId,
          departmentName: p.departmentName,
          programCode: p.programCode,
          semesterNumber: semMeta?.semesterNumber ?? p.semesterName,
          section: p.section,
          conducted: p.conductedClasses,
          attended: p.attendedClasses,
          present: p.presentCount,
          late: p.lateCount,
          absent: absentExplicitOrImplicit,
          excused: p.excusedCount,
          attendancePercentage: p.conductedClasses > 0 ? p.currentAttendance : null,
          trendDelta: p.trendDelta,
          riskCategory: rs?.riskCategory || 'LOW',
          riskScore: rs?.riskScore ?? 0,
          eligibilityStatus: eligibility.status,
          eligibilityTone: eligibility.tone,
        }
      })

    if (filters.status) {
      if (filters.status === 'present') studentRows = studentRows.filter((s) => s.present > 0)
      else if (filters.status === 'late') studentRows = studentRows.filter((s) => s.late > 0)
      else if (filters.status === 'absent') studentRows = studentRows.filter((s) => s.absent > 0)
      else if (filters.status === 'excused') studentRows = studentRows.filter((s) => s.excused > 0)
    }

    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase()
      studentRows = studentRows.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.erpId.toLowerCase().includes(q) ||
          s.departmentName.toLowerCase().includes(q) ||
          s.section.toLowerCase().includes(q)
      )
    }

    const sortBy = filters.sortBy || 'percentage'
    const sortDir = filters.sortOrder === 'asc' ? 1 : -1
    studentRows.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name) * sortDir
      if (sortBy === 'conducted') return (a.conducted - b.conducted) * sortDir
      if (sortBy === 'absent') return (a.absent - b.absent) * sortDir
      if (sortBy === 'riskScore') return (a.riskScore - b.riskScore) * sortDir
      return ((a.attendancePercentage ?? -1) - (b.attendancePercentage ?? -1)) * sortDir
    })

    const page = Math.max(1, Number(filters.page) || 1)
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 15))
    const totalRows = studentRows.length
    const paginatedStudents = studentRows.slice((page - 1) * limit, page * limit)

    // Faculty Attendance Activity (Admin/Faculty scoped)
    const facultyUsers = dataset.users.filter((u: any) => u.role === 'faculty' || u.role === 'employee')
    const facultyActivity = facultyUsers
      .filter((f: any) => role === 'admin' || refId(f) === actor.userId)
      .map((f: any) => {
        const fid = refId(f)
        const fSessions = sessions.filter((s: any) => refId(s.facultyId) === fid)
        const completed = fSessions.filter((s: any) => s.status === 'completed')
        let pres = 0
        let tot = 0
        for (const sess of completed) {
          const sessId = refId(sess)
          for (const rec of dataset.rawRecords) {
            if (refId(rec.sessionId) === sessId && rec.status !== 'rejected' && rec.status !== 'pending') {
              tot += 1
              if (rec.status === 'present' || rec.status === 'late' || rec.status === 'excused') pres += 1
            }
          }
        }
        const assignedSubs = dataset.subjects.filter((s: any) => refId(s.assignedFaculty) === fid)
        return {
          facultyId: fid,
          name: f.name,
          erpId: f.erpId,
          department: f.department || '',
          assignedSubjectsCount: assignedSubs.length,
          totalSessions: fSessions.length,
          completedSessions: completed.length,
          averageTurnoutPercentage: tot > 0 ? round1((pres / tot) * 100) : null,
        }
      })

    // Classroom Utilization (Admin primarily)
    const classroomUtilization =
      role === 'admin' || role === 'faculty'
        ? classrooms.map((room: any) => {
            const rid = refId(room)
            const ttSlots = dataset.timetable.filter((t: any) => refId(t.classroom) === rid)
            const roomSessions = sessions.filter((s: any) => refId(s.classroomId) === rid)
            const utilizationPct = round1(Math.min(100, (ttSlots.length / 36) * 100))
            return {
              classroomId: rid,
              name: room.name || room.roomNumber,
              code: room.roomNumber || room.name,
              building: room.building || 'Campus',
              capacity: room.capacity || 60,
              scheduledWeeklySlots: ttSlots.length,
              conductedSessions: roomSessions.filter((s: any) => s.status === 'completed').length,
              utilizationPercentage: utilizationPct,
            }
          })
        : []

    // Semester breakdown + Semester-over-Semester & Month-over-Month comparisons
    const semStatsMap = new Map<string, { semesterId: string; name: string; attended: number; total: number }>()
    for (const p of authCtx.profiles) {
      const sem = semMap.get(p.semesterId)
      const label = sem?.name || p.semesterName || 'Semester'
      if (!semStatsMap.has(p.semesterId)) {
        semStatsMap.set(p.semesterId, { semesterId: p.semesterId, name: label, attended: 0, total: 0 })
      }
      const st = semStatsMap.get(p.semesterId)!
      st.attended += p.attendedClasses
      st.total += p.conductedClasses
    }
    const semesterBreakdown = Array.from(semStatsMap.values()).map((s) => ({
      ...s,
      averageAttendance: s.total > 0 ? round1((s.attended / s.total) * 100) : null,
    }))

    const mTrends = aggregates.monthlyTrends || []
    let monthComparison: any = {
      insufficientData: true,
      note: 'Fewer than two calendar months have recorded attendance under the active filters.',
    }
    if (mTrends.length >= 2) {
      const prev = mTrends[mTrends.length - 2]
      const cur = mTrends[mTrends.length - 1]
      monthComparison = {
        insufficientData: false,
        currentPeriod: cur.month,
        currentRate: cur.attendanceRate,
        previousPeriod: prev.month,
        previousRate: prev.attendanceRate,
        delta: round1(cur.attendanceRate - prev.attendanceRate),
        note: `${cur.month} (${cur.attendanceRate}%) compared against ${prev.month} (${prev.attendanceRate}%)`,
      }
    }

    const activeSemsWithData = semesterBreakdown.filter((s) => s.averageAttendance !== null)
    let semesterComparison: any = {
      insufficientData: true,
      note: 'Insufficient attendance records across multiple semesters to compute semester-over-semester comparison.',
    }
    if (activeSemsWithData.length >= 2) {
      const prevSem = activeSemsWithData[activeSemsWithData.length - 2]
      const curSem = activeSemsWithData[activeSemsWithData.length - 1]
      semesterComparison = {
        insufficientData: false,
        currentPeriod: curSem.name,
        currentRate: curSem.averageAttendance,
        previousPeriod: prevSem.name,
        previousRate: prevSem.averageAttendance,
        delta: round1((curSem.averageAttendance || 0) - (prevSem.averageAttendance || 0)),
        note: `${curSem.name} compared with ${prevSem.name}`,
      }
    }

    // Class-wise breakdown by Program + Section
    const classMap = new Map<string, { key: string; programCode: string; section: string; students: number; attended: number; conducted: number }>()
    for (const p of authCtx.profiles) {
      const key = `${p.programId}|${p.section}`
      if (!classMap.has(key)) {
        classMap.set(key, {
          key,
          programCode: p.programCode,
          section: p.section,
          students: 0,
          attended: 0,
          conducted: 0,
        })
      }
      const c = classMap.get(key)!
      c.students += 1
      c.attended += p.attendedClasses
      c.conducted += p.conductedClasses
    }
    const classBreakdown = Array.from(classMap.values()).map((c) => ({
      ...c,
      averageAttendance: c.conducted > 0 ? round1((c.attended / c.conducted) * 100) : null,
    }))

    // Role-scoped filter options for UI selectors
    const filterOptions = {
      academicYears: dataset.years.map((y: any) => ({ id: refId(y), name: y.name })),
      semesters: dataset.semesters.map((s: any) => ({ id: refId(s), name: s.name, number: s.semesterNumber })),
      departments:
        role === 'admin'
          ? dataset.depts.map((d: any) => ({ id: refId(d), code: d.code, name: d.name }))
          : [],
      programs:
        role === 'admin'
          ? dataset.progs.map((p: any) => ({ id: refId(p), code: p.code, name: p.name }))
          : [],
      subjects: dataset.subjects
        .filter((s: any) => role !== 'faculty' || authCtx.facultySubjectIds?.has(refId(s)))
        .map((s: any) => ({ id: refId(s), code: s.code, name: s.name })),
      faculty:
        role === 'admin'
          ? facultyUsers.map((f: any) => ({ id: refId(f), name: f.name, erpId: f.erpId }))
          : [],
    }

    const shortageDistribution = {
      safe: studentRows.filter((s) => (s.attendancePercentage ?? 0) >= threshold).length,
      borderline: studentRows.filter(
        (s) => s.attendancePercentage !== null && s.attendancePercentage >= threshold - 10 && s.attendancePercentage < threshold
      ).length,
      critical: studentRows.filter(
        (s) => s.attendancePercentage !== null && s.attendancePercentage < threshold - 10
      ).length,
      noData: studentRows.filter((s) => s.attendancePercentage === null).length,
    }

    const activeStuRows = studentRows.filter((s) => s.conducted > 0 && s.attendancePercentage !== null)
    const instancePct = totalInstances > 0 ? round1((attendedTotal / totalInstances) * 100) : null
    const meanPct =
      activeStuRows.length > 0
        ? round1(activeStuRows.reduce((acc, s) => acc + (s.attendancePercentage || 0), 0) / activeStuRows.length)
        : instancePct
    const summaryPct = filters.status ? instancePct : meanPct

    const result = {
      scope: role,
      universityName: sysConfig.universityName,
      requiredThreshold: threshold,
      filtersApplied: filters,
      filterOptions,
      summary: {
        totalStudents: studentRows.length,
        totalSessions: sessions.length,
        completedSessions: sessions.filter((s: any) => s.status === 'completed').length,
        totalInstances,
        attendedInstances: attendedTotal,
        overallAttendancePercentage: summaryPct,
        instanceAttendancePercentage: instancePct,
        statusDistribution: statusMap,
        shortageDistribution,
        riskDistribution: riskRes.distribution,
        pendingCorrectionRequests: allCorrections.filter((c: any) => c.status === 'pending').length,
        eligibilitySummary: computeEligibilityStatus(summaryPct, threshold),
      },
      departments: role === 'admin' ? aggregates.departments : [],
      programs: role === 'admin' ? aggregates.programs : [],
      semesters: semesterBreakdown,
      subjects: aggregates.subjects,
      classes: classBreakdown,
      facultyActivity,
      classroomUtilization,
      monthlyTrends: mTrends,
      dailyTrends: aggregates.dailyTrends || [],
      weeklyPatterns: aggregates.weeklyPatterns || [],
      absenteeismPatterns: patternRes.patterns || [],
      comparisons: {
        currentMonthVsPrevious: monthComparison,
        currentSemesterVsPrevious: semesterComparison,
      },
      sessionHistory: sessions
        .slice(-20)
        .reverse()
        .map((s: any) => ({
          sessionId: refId(s),
          sessionCode: s.sessionCode,
          subjectCode: subMap.get(refId(s.subjectId))?.code || '',
          subjectName: subMap.get(refId(s.subjectId))?.name || 'Subject',
          section: s.section,
          status: s.status,
          startTime: s.startTime,
        })),
      correctionRequests: allCorrections.slice(0, 15),
      studentComparison: {
        items: paginatedStudents,
        pagination: {
          total: totalRows,
          page,
          limit,
          pages: Math.max(1, Math.ceil(totalRows / limit)),
        },
      },
      recordRows: filteredRecordRows.slice(0, 100),
      dataSource: aggregates.dataSource,
      includesSeedData: aggregates.includesSeedData,
      generatedAt: new Date().toISOString(),
    }

    setReportCache(cacheKey, result, 15000)
    return result
  },

  async getStudentReportCard(
    studentId: string,
    actor: { userId: string; role: string; name?: string }
  ) {
    const role = normalizeRole(actor.role)
    const sysConfig = await systemConfigService.getConfig()
    const threshold = sysConfig.attendanceMinThreshold || 75

    if (role === 'student' && studentId !== actor.userId) {
      throw new AppValidationError('Forbidden: Students can only view their own report card.', 403)
    }

    if (role === 'guardian') {
      const ok = await isGuardianAuthorizedForStudent(actor.userId, studentId)
      if (!ok) {
        throw new AppValidationError(
          'Forbidden: Guardian access requires an active, student-consented, and administrator-authorized link.',
          403
        )
      }
    } else if (role === 'other') {
      throw new AppValidationError('Forbidden: Unauthorized role.', 403)
    }

    // Faculty authorization check + builds full student profile via analytics engine
    const internalActor =
      role === 'guardian' ? { userId: studentId, role: 'student' } : actor

    const ctx = await analyticsAggregationService.buildAuthorizedContext(internalActor, {})
    const profile = ctx.profiles.find((p) => p.studentId === studentId)
    const user = ctx.userMap.get(studentId)

    if (!user || !profile) {
      if (role === 'faculty') {
        throw new AppValidationError('Forbidden or not found: Student is not enrolled in your classes.', 403)
      }
      throw new AppValidationError('Student enrollment profile not found.', 404)
    }

    const riskRes = await riskPredictionService.getStudentRisk(studentId, internalActor)
    const eligibility = computeEligibilityStatus(profile.conductedClasses > 0 ? profile.currentAttendance : null, threshold)

    const monthBuckets = new Map<string, { month: string; attended: number; total: number }>()
    for (const item of profile.chronologicalTimeline) {
      const dt = new Date(item.date)
      const mKey = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`
      if (!monthBuckets.has(mKey)) monthBuckets.set(mKey, { month: mKey, attended: 0, total: 0 })
      const b = monthBuckets.get(mKey)!
      b.total += 1
      if (item.status === 'present' || item.status === 'late' || item.status === 'excused') b.attended += 1
    }

    const monthlyTrend = Array.from(monthBuckets.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => ({
        ...m,
        percentage: m.total > 0 ? round1((m.attended / m.total) * 100) : 0,
      }))

    const semMeta = ctx.semMap.get(profile.semesterId)
    const missedTotal = Math.max(0, profile.conductedClasses - profile.attendedClasses)

    return {
      reportCardId: `rc-${studentId}`,
      universityName: sysConfig.universityName,
      universityShortName: sysConfig.universityShortName,
      generatedAt: new Date().toISOString(),
      student: {
        id: profile.studentId,
        name: profile.studentName,
        erpId: profile.erpId,
        email: user.email,
        department: profile.departmentName,
        program: profile.programName,
        programCode: profile.programCode,
        semester: semMeta?.semesterNumber ?? profile.semesterName,
        section: profile.section,
      },
      summary: {
        conductedClasses: profile.conductedClasses,
        attendedClasses: profile.attendedClasses,
        missedClasses: missedTotal,
        presentCount: profile.presentCount,
        lateCount: profile.lateCount,
        absentCount: missedTotal,
        excusedCount: profile.excusedCount,
        overallPercentage: profile.conductedClasses > 0 ? profile.currentAttendance : null,
        requiredThreshold: threshold,
        eligibilityStatus: eligibility.status,
        eligibilityTone: eligibility.tone,
        trendDelta: profile.trendDelta,
      },
      subjects: profile.subjectBreakdown.map((sub) => ({
        subjectId: sub.subjectId,
        code: sub.subjectCode,
        name: sub.subjectName,
        conducted: sub.conductedClasses,
        attended: sub.attendedClasses,
        missed: Math.max(0, sub.conductedClasses - sub.attendedClasses),
        late: sub.lateCount,
        percentage: sub.conductedClasses > 0 ? sub.attendancePercentage : null,
        shortageWarning: sub.conductedClasses > 0 && sub.attendancePercentage < threshold,
      })),
      monthlyTrend,
      riskAssessment: {
        riskCategory: riskRes.riskCategory,
        riskScore: riskRes.riskScore,
        modelVersion: riskRes.modelVersion,
        contributingFactors: riskRes.contributingFactors || [],
        recommendedActions: riskRes.recommendedActions || [],
      },
      academicExaminationNotice:
        'Attendance Performance Summary Only — University examination marks, grades, and CGPA are maintained separately by the Examination Cell and are never fabricated or inferred from attendance.',
      examinationGradesIncluded: false,
    }
  },

  async generateAndPersistReport(
    actor: { userId: string; role: string; name?: string },
    params: {
      scope: GeneratedReportScope
      format?: ReportExportFormat
      filters?: ReportFilterParams
      title?: string
      studentId?: string
    },
    ipAddress?: string | null
  ) {
    const role = normalizeRole(actor.role)
    if (role === 'guardian' || role === 'other') {
      throw new AppValidationError('Forbidden: Not permitted to generate institutional exports.', 403)
    }
    if (role === 'student' && params.scope !== 'student' && params.scope !== 'report_card') {
      throw new AppValidationError('Forbidden: Students can only export their own attendance report or report card.', 403)
    }
    if (role === 'faculty' && (params.scope === 'university' || params.scope === 'department' || params.scope === 'program')) {
      throw new AppValidationError('Forbidden: Faculty cannot export department, program, or university-wide reports.', 403)
    }

    const format: ReportExportFormat = params.format || 'pdf'
    const filters = params.filters || {}
    let payload: any
    let rowCount = 0
    let title = params.title || ''

    if (params.scope === 'report_card') {
      const targetStudent = role === 'student' ? actor.userId : params.studentId || filters.studentId
      if (!targetStudent) {
        throw new AppValidationError('studentId is required for student report card export.', 400)
      }
      const rc = await this.getStudentReportCard(targetStudent, actor)
      payload = { kind: 'report_card', ...rc }
      rowCount = rc.subjects.length
      title = title || `UniS Student Performance Report Card — ${rc.student.name} (${rc.student.erpId})`
    } else {
      const reportData = await this.getAttendanceReport(actor, filters)
      payload = { kind: 'attendance_report', ...reportData }
      rowCount = reportData.studentComparison.pagination.total
      const scopeLabel =
        params.scope === 'student'
          ? 'Student Attendance Report'
          : params.scope === 'faculty'
          ? 'Faculty Performance & Class Report'
          : params.scope === 'department'
          ? 'Department Attendance Analytics Report'
          : params.scope === 'program'
          ? 'Program Attendance Report'
          : 'University-Wide Attendance & Intelligence Report'
      title = title || `UniS ${scopeLabel}`
    }

    const reportCode = `RPT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${uuidv4().slice(0, 6).toUpperCase()}`
    const doc = {
      _id: reportCode,
      id: reportCode,
      reportCode,
      generatedBy: actor.userId,
      generatedByRole: role,
      scope: params.scope,
      title,
      format,
      filters,
      summaryStats: payload.summary,
      payload,
      rowCount,
      generatedAt: new Date(),
      expiresAt: new Date(Date.now() + 90 * 86400000),
    }

    let saved: any = doc
    if (isDbConnected()) {
      try {
        const created = await GeneratedReportModel.create({
          reportCode: doc.reportCode,
          generatedBy: doc.generatedBy,
          generatedByRole: doc.generatedByRole,
          scope: doc.scope,
          title: doc.title,
          format: doc.format,
          filters: doc.filters,
          summaryStats: doc.summaryStats,
          payload: doc.payload,
          rowCount: doc.rowCount,
          generatedAt: doc.generatedAt,
          expiresAt: doc.expiresAt,
        })
        saved = created.toJSON()
        saved.id = saved.reportCode
      } catch (_e) {}
    } else {
      reportingStore.reports.unshift(doc)
      if (reportingStore.reports.length > 80) reportingStore.reports.length = 80
    }

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'REPORT_GENERATED',
      targetEntity: 'GeneratedReport',
      targetId: saved.reportCode || saved._id?.toString(),
      ipAddress,
      afterValue: { scope: params.scope, format, title, rowCount },
      outcome: 'success',
      reason: `Generated ${format.toUpperCase()} report (${params.scope})`,
    })

    return {
      ...saved,
      downloadUrl: `/api/reports/history/${saved.reportCode || saved._id}/download?format=${format}`,
    }
  },

  async listHistory(actor: { userId: string; role: string }, limit = 30) {
    const role = normalizeRole(actor.role)
    if (role === 'guardian' || role === 'other') {
      throw new AppValidationError('Forbidden: Not permitted to view report archive.', 403)
    }

    if (isDbConnected()) {
      const q = role === 'admin' ? {} : { generatedBy: actor.userId }
      return await GeneratedReportModel.find(q)
        .select('-payload')
        .sort({ generatedAt: -1 })
        .limit(limit)
        .lean()
    }

    return reportingStore.reports
      .filter((r) => role === 'admin' || r.generatedBy === actor.userId)
      .slice(0, limit)
      .map(({ payload: _p, ...meta }) => meta)
  },

  async getReportById(idOrCode: string, actor: { userId: string; role: string }) {
    const role = normalizeRole(actor.role)
    let rep: any = null

    if (isDbConnected()) {
      rep = await GeneratedReportModel.findOne({
        $or: [{ reportCode: idOrCode }, ...(idOrCode.length === 24 ? [{ _id: idOrCode }] : [])],
      }).lean()
    } else {
      rep = reportingStore.reports.find((r) => r.reportCode === idOrCode || r._id === idOrCode || r.id === idOrCode) || null
    }

    if (!rep) throw new AppValidationError('Report not found.', 404)
    if (role !== 'admin' && String(rep.generatedBy) !== actor.userId) {
      throw new AppValidationError('Forbidden: You can only view or download reports you generated.', 403)
    }
    return rep
  },

  // ─── Saved Report Filter Configurations ─────────────────────────────────────
  async listConfigs(actor: { userId: string; role: string }) {
    const role = normalizeRole(actor.role)
    if (isDbConnected()) {
      const q = role === 'admin' ? {} : { $or: [{ ownerId: actor.userId }, { isShared: true }] }
      return await ReportConfigurationModel.find(q).sort({ updatedAt: -1 }).lean()
    }
    return reportingStore.configs.filter((c) => role === 'admin' || c.ownerId === actor.userId || c.isShared)
  },

  async createConfig(
    actor: { userId: string; role: string },
    body: {
      name: string
      reportScope: ReportConfigScope
      filters?: Record<string, any>
      defaultFormat?: 'pdf' | 'xlsx' | 'csv' | 'html'
      isShared?: boolean
      scheduleFrequency?: ReportScheduleFrequency
    }
  ) {
    if (!body.name?.trim()) throw new AppValidationError('Configuration name is required.', 400)
    const cfg = {
      _id: `rcfg-${uuidv4().slice(0, 8)}`,
      id: '',
      name: body.name.trim().slice(0, 140),
      ownerId: actor.userId,
      ownerRole: actor.role,
      reportScope: body.reportScope || 'university',
      filters: body.filters || {},
      defaultFormat: body.defaultFormat || 'pdf',
      isShared: actor.role === 'admin' ? Boolean(body.isShared) : false,
      scheduleFrequency: actor.role === 'admin' ? body.scheduleFrequency || 'none' : 'none',
      lastRunAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    cfg.id = cfg._id

    if (isDbConnected()) {
      const { _id: _omitId, id: _omitStrId, ...dbCfg } = cfg
      const created = await ReportConfigurationModel.create(dbCfg)
      return created.toJSON()
    }
    reportingStore.configs.unshift(cfg)
    return cfg
  },

  async deleteConfig(id: string, actor: { userId: string; role: string }) {
    if (isDbConnected()) {
      const found = await ReportConfigurationModel.findById(id)
      if (!found) throw new AppValidationError('Configuration not found.', 404)
      if (actor.role !== 'admin' && found.ownerId !== actor.userId) {
        throw new AppValidationError('Forbidden: Cannot delete another user configuration.', 403)
      }
      await ReportConfigurationModel.deleteOne({ _id: id })
      return true
    }
    const idx = reportingStore.configs.findIndex((c) => c._id === id || c.id === id)
    if (idx === -1) throw new AppValidationError('Configuration not found.', 404)
    if (actor.role !== 'admin' && reportingStore.configs[idx].ownerId !== actor.userId) {
      throw new AppValidationError('Forbidden: Cannot delete another user configuration.', 403)
    }
    reportingStore.configs.splice(idx, 1)
    return true
  },
}
