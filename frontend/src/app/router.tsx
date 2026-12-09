import { Suspense, lazy } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from '../modules/auth/AuthContext'
import { LoginPage } from '../modules/auth/LoginPage'
import { RegisterPage } from '../modules/auth/RegisterPage'
import { ForgotPasswordPage } from '../modules/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '../modules/auth/ResetPasswordPage'
import { UnauthorizedPage } from '../modules/auth/UnauthorizedPage'
import { AppShell } from './layouts/AppShell'
import { LoadingScreen } from '../shared/ui/LoadingScreen'

// Admin Phase 1–3 Views
import { AdminDashboard } from '../modules/admin/AdminDashboard'
import { UserManagement } from '../modules/admin/UserManagement'
import { AcademicsManagement } from '../modules/admin/AcademicsManagement'
import { AttendanceOversight } from '../modules/admin/AttendanceOversight'
import { AdminAuditLogsPage } from '../modules/admin/AdminAuditLogsPage'
import { GeofencingConfig } from '../modules/admin/GeofencingConfig'
import { NotificationCenterPage } from '../modules/notifications/NotificationCenterPage'
import { AnnouncementsPage } from '../modules/notifications/AnnouncementsPage'
import { NotificationPreferencesPage } from '../modules/notifications/NotificationPreferencesPage'
import { AdminNotificationsPage } from '../modules/notifications/AdminNotificationsPage'
import { FacultyNotificationsPage } from '../modules/notifications/FacultyNotificationsPage'

// Lazy-Loaded Heavy AI, Reporting, Guardian & Admin Ops Modules (Code Splitting)
const AIAnalyticsPage = lazy(() => import('../modules/admin/AIAnalyticsPage').then((m) => ({ default: m.AIAnalyticsPage })))
const StudentRiskDashboardPage = lazy(() => import('../modules/admin/StudentRiskDashboardPage').then((m) => ({ default: m.StudentRiskDashboardPage })))
const AbsenteeismPatternsPage = lazy(() => import('../modules/admin/AbsenteeismPatternsPage').then((m) => ({ default: m.AbsenteeismPatternsPage })))
const ModelEvaluationPage = lazy(() => import('../modules/admin/ModelEvaluationPage').then((m) => ({ default: m.ModelEvaluationPage })))
const AICopilotWorkspacePage = lazy(() => import('../modules/ai/AICopilotWorkspacePage').then((m) => ({ default: m.AICopilotWorkspacePage })))
const AdminReports = lazy(() => import('../modules/admin/AdminReports').then((m) => ({ default: m.AdminReports })))
const ReportsDashboardPage = lazy(() => import('../modules/reporting/ReportsDashboardPage').then((m) => ({ default: m.ReportsDashboardPage })))
const StudentReportCardPage = lazy(() => import('../modules/reporting/StudentReportCardPage').then((m) => ({ default: m.StudentReportCardPage })))
const GuardianDashboard = lazy(() => import('../modules/guardian/GuardianDashboard').then((m) => ({ default: m.GuardianDashboard })))
const SystemAuditLogsPage = lazy(() => import('../modules/adminOps/SystemAuditLogsPage').then((m) => ({ default: m.SystemAuditLogsPage })))
const SystemHealthPage = lazy(() => import('../modules/adminOps/SystemHealthPage').then((m) => ({ default: m.SystemHealthPage })))
const BackupManagementPage = lazy(() => import('../modules/adminOps/BackupManagementPage').then((m) => ({ default: m.BackupManagementPage })))
const SystemConfigurationPage = lazy(() => import('../modules/adminOps/SystemConfigurationPage').then((m) => ({ default: m.SystemConfigurationPage })))

// Admin Phase 2 Views
import { UniversityOverview } from '../modules/admin/UniversityOverview'
import { DepartmentsPage } from '../modules/admin/DepartmentsPage'
import { DepartmentDetail } from '../modules/admin/DepartmentDetail'
import { ProgramsPage } from '../modules/admin/ProgramsPage'
import { ProgramDetail } from '../modules/admin/ProgramDetail'
import { AcademicYearsPage } from '../modules/admin/AcademicYearsPage'
import { SemestersPage } from '../modules/admin/SemestersPage'
import { SubjectsPage } from '../modules/admin/SubjectsPage'
import { SubjectDetail } from '../modules/admin/SubjectDetail'
import { StudentEnrollmentPage } from '../modules/admin/StudentEnrollmentPage'
import { FacultyManagementPage } from '../modules/admin/FacultyManagementPage'
import { ClassroomsManagement } from '../modules/admin/ClassroomsPage'
import { ClassroomDetail } from '../modules/admin/ClassroomDetail'
import { TimetablePage } from '../modules/admin/TimetablePage'
import { ConflictView } from '../modules/admin/ConflictView'

// Faculty Views (Phase 1–3)
import { FacultyDashboard } from '../modules/faculty/FacultyDashboard'
import { FacultyClasses } from '../modules/faculty/FacultyClasses'
import { FacultyStudents } from '../modules/faculty/FacultyStudents'
import { FacultyTimetable } from '../modules/faculty/FacultyTimetable'
import { FacultyAcademicDashboard } from '../modules/faculty/FacultyAcademicDashboard'
import { SubjectDetailPage } from '../modules/faculty/SubjectDetailPage'
import { TeachingTimetable } from '../modules/faculty/TeachingTimetable'
import { WorkloadOverview } from '../modules/faculty/WorkloadOverview'
import { FacultyLiveSessionPage } from '../modules/faculty/FacultyLiveSessionPage'
import { FacultyHistoryPage } from '../modules/faculty/FacultyHistoryPage'
import { FacultyIntelligencePage } from '../modules/faculty/FacultyIntelligencePage'

// Student Views (Phase 1–3)
import { StudentDashboard } from '../modules/student/StudentDashboard'
import { StudentTimetable } from '../modules/student/StudentTimetable'
import { StudentNotices } from '../modules/student/StudentNotices'
import { StudentProfile } from '../modules/student/StudentProfile'
import { AcademicProfilePage } from '../modules/student/AcademicProfilePage'
import { EnrolledSubjectsPage } from '../modules/student/EnrolledSubjectsPage'
import { WeeklyTimetablePage } from '../modules/student/WeeklyTimetablePage'
import { ClassroomInfoPage } from '../modules/student/ClassroomInfoPage'
import { StudentMarkAttendancePage } from '../modules/student/StudentMarkAttendancePage'
import { StudentAttendanceHistoryPage } from '../modules/student/StudentAttendanceHistoryPage'
import { StudentIntelligencePage } from '../modules/student/StudentIntelligencePage'

// Shared Settings View
import { Settings } from '../shared/ui/Settings'

function RequireAuth({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const { user, isLoading } = useAuth()
  if (isLoading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace />

  if (roles) {
    const userRole =
      user.role === 'employee' ? 'faculty' : user.role === 'parent' ? 'guardian' : user.role
    const normalizedRoles = roles.map((r) =>
      r === 'employee' ? 'faculty' : r === 'parent' ? 'guardian' : r
    )
    if (!normalizedRoles.includes(userRole) && !normalizedRoles.includes(user.role)) {
      return <Navigate to="/unauthorized" replace />
    }
  }

  return <Suspense fallback={<LoadingScreen />}>{children}</Suspense>
}

export function AppRouter() {
  const { user, isLoading } = useAuth()

  if (isLoading) return <LoadingScreen />

  const normalizedRole = user
    ? user.role === 'employee'
      ? 'faculty'
      : user.role === 'parent'
      ? 'guardian'
      : user.role
    : 'login'
  const homePath = user ? `/${normalizedRole}` : '/login'

  return (
    <Routes>
      {/* Public Auth Routes */}
      <Route path="/login" element={user ? <Navigate to={homePath} replace /> : <LoginPage />} />
      <Route path="/register" element={user ? <Navigate to={homePath} replace /> : <RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* Admin Portal Routes */}
      <Route
        path="/admin"
        element={
          <RequireAuth roles={['admin']}>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="users" element={<UserManagement />} />
        <Route path="university" element={<UniversityOverview />} />
        <Route path="departments" element={<DepartmentsPage />} />
        <Route path="departments/:id" element={<DepartmentDetail />} />
        <Route path="programs" element={<ProgramsPage />} />
        <Route path="programs/:id" element={<ProgramDetail />} />
        <Route path="academic-years" element={<AcademicYearsPage />} />
        <Route path="semesters" element={<SemestersPage />} />
        <Route path="subjects" element={<SubjectsPage />} />
        <Route path="subjects/:id" element={<SubjectDetail />} />
        <Route path="students/enrollment" element={<StudentEnrollmentPage />} />
        <Route path="faculty-management" element={<FacultyManagementPage />} />
        <Route path="academics" element={<AcademicsManagement />} />
        <Route path="classrooms" element={<ClassroomsManagement />} />
        <Route path="classrooms/:id" element={<ClassroomDetail />} />
        <Route path="timetable" element={<TimetablePage />} />
        <Route path="conflicts" element={<ConflictView />} />
        <Route path="attendance" element={<AttendanceOversight />} />
        <Route path="geofencing" element={<GeofencingConfig />} />
        <Route path="audit-logs" element={<AdminAuditLogsPage />} />
        <Route path="analytics" element={<AIAnalyticsPage />} />
        <Route path="ai-risk" element={<StudentRiskDashboardPage />} />
        <Route path="ai-patterns" element={<AbsenteeismPatternsPage />} />
        <Route path="ai-models" element={<ModelEvaluationPage />} />
        <Route path="copilot" element={<AICopilotWorkspacePage />} />
        <Route path="notifications" element={<NotificationCenterPage />} />
        <Route path="notifications-hub" element={<AdminNotificationsPage />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="notification-preferences" element={<NotificationPreferencesPage />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="department-analytics" element={<ReportsDashboardPage initialTab="department" />} />
        <Route path="university-analytics" element={<ReportsDashboardPage initialTab="university" />} />
        <Route path="export-center" element={<ReportsDashboardPage initialTab="exports" />} />
        <Route path="student-report-card/:studentId" element={<StudentReportCardPage />} />
        <Route path="system-audit" element={<SystemAuditLogsPage />} />
        <Route path="system-health" element={<SystemHealthPage />} />
        <Route path="backups" element={<BackupManagementPage />} />
        <Route path="system-config" element={<SystemConfigurationPage />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      {/* Faculty Portal Routes */}
      <Route
        path="/faculty"
        element={
          <RequireAuth roles={['faculty', 'employee', 'admin']}>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<FacultyDashboard />} />
        <Route path="live-session" element={<FacultyLiveSessionPage />} />
        <Route path="sessions/:id" element={<FacultyLiveSessionPage />} />
        <Route path="history" element={<FacultyHistoryPage />} />
        <Route path="academic" element={<FacultyAcademicDashboard />} />
        <Route path="subjects/:id" element={<SubjectDetailPage />} />
        <Route path="teaching-timetable" element={<TeachingTimetable />} />
        <Route path="workload" element={<WorkloadOverview />} />
        <Route path="classes" element={<FacultyClasses />} />
        <Route path="attendance" element={<FacultyLiveSessionPage />} />
        <Route path="students" element={<FacultyStudents />} />
        <Route path="timetable" element={<FacultyTimetable />} />
        <Route path="analytics" element={<FacultyIntelligencePage />} />
        <Route path="copilot" element={<AICopilotWorkspacePage />} />
        <Route path="notifications" element={<FacultyNotificationsPage />} />
        <Route path="notifications-inbox" element={<NotificationCenterPage />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="notification-preferences" element={<NotificationPreferencesPage />} />
        <Route path="reports" element={<ReportsDashboardPage initialTab="faculty" />} />
        <Route path="export-center" element={<ReportsDashboardPage initialTab="exports" />} />
        <Route path="student-report-card/:studentId" element={<StudentReportCardPage />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      {/* Employee Route Alias */}
      <Route path="/employee" element={<Navigate to="/faculty" replace />} />
      <Route path="/employee/*" element={<Navigate to="/faculty" replace />} />

      {/* Student Portal Routes */}
      <Route
        path="/student"
        element={
          <RequireAuth roles={['student', 'admin']}>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<StudentDashboard />} />
        <Route path="mark-attendance" element={<StudentMarkAttendancePage />} />
        <Route path="history" element={<StudentAttendanceHistoryPage />} />
        <Route path="academic-profile" element={<AcademicProfilePage />} />
        <Route path="subjects" element={<EnrolledSubjectsPage />} />
        <Route path="weekly-timetable" element={<WeeklyTimetablePage />} />
        <Route path="classroom-info" element={<ClassroomInfoPage />} />
        <Route path="attendance" element={<StudentMarkAttendancePage />} />
        <Route path="timetable" element={<StudentTimetable />} />
        <Route path="analytics" element={<StudentIntelligencePage />} />
        <Route path="copilot" element={<AICopilotWorkspacePage />} />
        <Route path="reports" element={<ReportsDashboardPage initialTab="overview" />} />
        <Route path="report-card" element={<StudentReportCardPage />} />
        <Route path="notifications" element={<NotificationCenterPage />} />
        <Route path="notification-preferences" element={<NotificationPreferencesPage />} />
        <Route path="announcements" element={<StudentNotices />} />
        <Route path="profile" element={<StudentProfile />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      {/* Guardian Portal Routes */}
      <Route
        path="/guardian"
        element={
          <RequireAuth roles={['guardian', 'parent', 'admin']}>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<GuardianDashboard />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="/parent" element={<Navigate to="/guardian" replace />} />
      <Route path="/parent/*" element={<Navigate to="/guardian" replace />} />

      {/* Default Routes */}
      <Route path="/" element={<Navigate to={homePath} replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
