import { Request, Response } from 'express'
import { AuthenticatedRequest } from '../middleware/auth.middleware'
import { userService } from '../services/userService'
import { academicService } from '../services/academicService'
import { attendanceEngine } from '../services/attendanceEngine.service'

export const statsController = {
  async getAdminStats(_req: Request, res: Response) {
    try {
      const [stats, univ, overview] = await Promise.all([
        userService.getAdminStats(),
        academicService.getUniversityOverview(),
        attendanceEngine.getAdminOverview(),
      ])
      return res.json({
        success: true,
        stats: {
          ...stats,
          liveCounts: {
            totalStudents: univ.totalStudents,
            totalFaculty: univ.totalFaculty,
            departments: univ.totalDepartments,
            programs: univ.totalPrograms,
            subjects: univ.totalSubjects,
            classrooms: univ.totalClassrooms,
          },
          liveAttendanceRate: overview.overallAttendanceRate,
          activeSessionsCount: overview.activeSessionsCount,
        },
      })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message })
    }
  },

  async getFacultyStats(req: AuthenticatedRequest, res: Response) {
    try {
      const facultyId = req.user!.userId
      const [sessions, subjects, timetable] = await Promise.all([
        attendanceEngine.getFacultyHistory(facultyId, {}),
        academicService.listSubjects({ assignedFaculty: facultyId }),
        academicService.getMyTimetable(facultyId, 'faculty'),
      ])
      const liveSess = sessions.find((s: any) => s.status === 'active') || sessions[0] || null
      const completed = sessions.filter((s: any) => s.status === 'completed')
      return res.json({
        success: true,
        stats: {
          assignedSubjectsCount: subjects.length,
          totalSessions: sessions.length,
          completedSessions: completed.length,
          activeClass: liveSess
            ? {
                sessionId: liveSess._id || liveSess.id,
                code: liveSess.subjectId?.code || liveSess.sessionCode,
                section: liveSess.section,
                status: liveSess.status,
              }
            : null,
          todayClasses: timetable.slice(0, 6),
        },
      })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message })
    }
  },

  async getStudentStats(req: AuthenticatedRequest, res: Response) {
    try {
      const studentId = req.user!.userId
      const [summary, timetable] = await Promise.all([
        attendanceEngine.getStudentSummary(studentId),
        academicService.getMyTimetable(studentId, 'student'),
      ])
      const atRiskSubjects = (summary.subjects || []).filter((s: any) => s.atRisk)
      return res.json({
        success: true,
        stats: {
          overallAttendance: summary.overallPercentage,
          classesAttended: summary.attended,
          totalClasses: summary.total,
          alertsCount: atRiskSubjects.length,
          atRiskWarning:
            atRiskSubjects.length > 0
              ? `Attention: ${atRiskSubjects.map((s: any) => `${s.code} (${s.percentage}%)`).join(', ')} below 75%`
              : null,
          todayClasses: timetable.slice(0, 6),
          subjectWise: summary.subjects || [],
        },
      })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message })
    }
  },
}
