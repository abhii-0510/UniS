export type RiskCategory = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'

export interface InstitutionalThresholds {
  requiredPercentage: number // Default: 75%
  moderateBufferPercentage: number // Default: 83% (approaching threshold warning zone)
  highRiskPercentage: number // Default: 78%
  criticalPercentage: number // Default: 75% (below institutional mandate)
  consecutiveAbsenceAlert: number // Default: 2+ consecutive classes
  lateRateAlertPercentage: number // Default: 25%
}

export const DEFAULT_THRESHOLDS: InstitutionalThresholds = {
  requiredPercentage: 75,
  moderateBufferPercentage: 83,
  highRiskPercentage: 78,
  criticalPercentage: 75,
  consecutiveAbsenceAlert: 2,
  lateRateAlertPercentage: 25,
}

export interface AnalyticsFilters {
  academicYearId?: string
  semesterId?: string
  departmentId?: string
  programId?: string
  subjectId?: string
  section?: string
  from?: string
  to?: string
}

export interface ActorContext {
  userId: string
  role: string
  department?: string
}

export interface StudentSubjectStat {
  subjectId: string
  subjectCode: string
  subjectName: string
  departmentId: string
  departmentName: string
  programId: string
  semesterId: string
  conductedClasses: number
  attendedClasses: number
  presentCount: number
  lateCount: number
  excusedCount: number
  missedClasses: number
  attendancePercentage: number
  recentAttendancePercentage: number | null
  trendDelta: number | null
  remainingClasses: number
  consecutiveAbsences: number
  maxConsecutiveAbsences: number
  sessionsTimeline: Array<{
    sessionId: string
    sessionCode: string
    date: string
    weekday: string
    status: 'present' | 'late' | 'excused' | 'absent'
    lateArrived: boolean
  }>
}

export interface StudentAttendanceProfile {
  studentId: string
  studentName: string
  erpId: string
  email: string
  departmentId: string
  departmentName: string
  programId: string
  programName: string
  programCode: string
  semesterId: string
  semesterName: string
  academicYearId: string
  section: string
  conductedClasses: number
  attendedClasses: number
  presentCount: number
  lateCount: number
  excusedCount: number
  missedClasses: number
  currentAttendance: number
  recentAttendance: number | null
  priorAttendance: number | null
  trendDelta: number | null
  consecutiveAbsences: number
  maxConsecutiveAbsences: number
  consistencyScore: number
  remainingScheduledClasses: number
  subjectBreakdown: StudentSubjectStat[]
  chronologicalTimeline: Array<{
    sessionId: string
    sessionCode: string
    subjectId: string
    subjectCode: string
    subjectName: string
    date: string
    weekday: string
    status: 'present' | 'late' | 'excused' | 'absent'
  }>
}

export interface PredictionProvenance {
  modelVersion: string
  predictionMethod: 'deterministic-rule-baseline' | 'statistical-linear-projection' | 'logistic-regression-v1'
  trainingDatasetSize: number
  dataSource: 'mongodb' | 'hybrid-memory-store'
  includesSeedData: boolean
  disclaimer: string
}
