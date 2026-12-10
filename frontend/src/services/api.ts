import axios from 'axios'

/**
 * Resolves the backend origin for REST API and Socket.IO connections.
 * When opened from a phone/LAN device (non-localhost hostname) while VITE_API_URL
 * is unset or points to localhost, returns '' so requests stay same-origin and
 * route through Vite's /api and /socket.io proxy (works for both HTTP and HTTPS).
 */
export function resolveApiOrigin(): string {
  const configured = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '')
  if (typeof window !== 'undefined') {
    const pageHost = window.location.hostname
    const isPageLocal = pageHost === 'localhost' || pageHost === '127.0.0.1'
    const isConfiguredLocal =
      !configured || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured)

    if (!isPageLocal && isConfiguredLocal) {
      return ''
    }
  }
  return configured || 'http://localhost:4000'
}

const BASE_URL = resolveApiOrigin() + '/api/v1'

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 60000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
})

export function getStoredAuthToken(): string | null {
  try {
    return window.localStorage?.getItem('token') || window.sessionStorage?.getItem('token') || null
  } catch {
    return null
  }
}

export function clearStoredAuthSession() {
  try {
    window.localStorage?.removeItem('token')
    window.localStorage?.removeItem('user')
  } catch {}
  try {
    window.sessionStorage?.removeItem('token')
    window.sessionStorage?.removeItem('user')
  } catch {}
}

// Request interceptor to attach JWT token
api.interceptors.request.use((config) => {
  const token = getStoredAuthToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Response interceptor for auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !window.location.pathname.includes('/login')) {
      clearStoredAuthSession()
      window.dispatchEvent(new CustomEvent('auth:unauthorized'))
    } else if (!error.response && error.code === 'ECONNABORTED') {
      error.message = 'Request timed out. Please verify network stability and retry.'
    } else if (!error.response) {
      error.message = 'Network unreachable. Please check backend connectivity and try again.'
    }
    return Promise.reject(error)
  }
)

export const authApi = {
  login: (data: { identifier: string; password: string; portal?: string }) =>
    api.post('/auth/login', data).then((res) => res.data),
  googleSignIn: (data: {
    credential?: string
    accessToken?: string
    role?: string
    universityName?: string
    universityShortName?: string
  }) =>
    api.post('/auth/google', data).then((res) => res.data),
  register: (data: any) =>
    api.post('/auth/register', data).then((res) => res.data),
  me: () => api.get('/auth/me').then((res) => res.data),
  forgotPassword: (data: { identifier: string }) =>
    api.post('/auth/forgot-password', data).then((res) => res.data),
  resetPassword: (data: { token: string; newPassword: string }) =>
    api.post('/auth/reset-password', data).then((res) => res.data),
  logout: () => api.post('/auth/logout').then((res) => res.data),
}

export const usersApi = {
  listUsers: (params?: { search?: string; role?: string; department?: string; status?: string; page?: number; limit?: number }) =>
    api.get('/users', { params }).then((res) => res.data),
  getUser: (id: string) => api.get(`/users/${id}`).then((res) => res.data),
  createUser: (data: any) => api.post('/users', data).then((res) => res.data),
  updateUser: (id: string, data: any) => api.put(`/users/${id}`, data).then((res) => res.data),
  toggleStatus: (id: string) => api.patch(`/users/${id}/status`).then((res) => res.data),
  deleteUser: (id: string) => api.delete(`/users/${id}`).then((res) => res.data),
  updateProfile: (data: any) => api.put('/users/profile', data).then((res) => res.data),
  changePassword: (data: any) => api.put('/users/change-password', data).then((res) => res.data),
}

export const statsApi = {
  getAdminStats: () => api.get('/stats/admin').then((res) => res.data),
  getFacultyStats: () => api.get('/stats/faculty').then((res) => res.data),
  getStudentStats: () => api.get('/stats/student').then((res) => res.data),
}

export const universityApi = {
  getOverview: () => api.get('/university/overview').then((res) => res.data),
}

export const departmentsApi = {
  list: (params?: { search?: string; status?: string }) =>
    api.get('/departments', { params }).then((res) => res.data),
  getOne: (id: string) => api.get(`/departments/${id}`).then((res) => res.data),
  create: (data: any) => api.post('/departments', data).then((res) => res.data),
  update: (id: string, data: any) => api.put(`/departments/${id}`, data).then((res) => res.data),
  toggleStatus: (id: string) => api.patch(`/departments/${id}/status`).then((res) => res.data),
  remove: (id: string) => api.delete(`/departments/${id}`).then((res) => res.data),
}

export const programsApi = {
  list: (params?: { department?: string; status?: string; degreeType?: string; search?: string }) =>
    api.get('/programs', { params }).then((res) => res.data),
  getOne: (id: string) => api.get(`/programs/${id}`).then((res) => res.data),
  create: (data: any) => api.post('/programs', data).then((res) => res.data),
  update: (id: string, data: any) => api.put(`/programs/${id}`, data).then((res) => res.data),
  remove: (id: string) => api.delete(`/programs/${id}`).then((res) => res.data),
}

export const academicYearsApi = {
  list: () => api.get('/academic-years').then((res) => res.data),
  getOne: (id: string) => api.get(`/academic-years/${id}`).then((res) => res.data),
  create: (data: any) => api.post('/academic-years', data).then((res) => res.data),
  update: (id: string, data: any) => api.put(`/academic-years/${id}`, data).then((res) => res.data),
  activate: (id: string) => api.patch(`/academic-years/${id}/activate`).then((res) => res.data),
  remove: (id: string) => api.delete(`/academic-years/${id}`).then((res) => res.data),
}

export const semestersApi = {
  list: (params?: { academicYear?: string; program?: string; status?: string }) =>
    api.get('/semesters', { params }).then((res) => res.data),
  getOne: (id: string) => api.get(`/semesters/${id}`).then((res) => res.data),
  create: (data: any) => api.post('/semesters', data).then((res) => res.data),
  update: (id: string, data: any) => api.put(`/semesters/${id}`, data).then((res) => res.data),
  remove: (id: string) => api.delete(`/semesters/${id}`).then((res) => res.data),
}

export const subjectsApi = {
  list: (params?: { department?: string; program?: string; semester?: string; subjectType?: string; assignedFaculty?: string; status?: string; search?: string }) =>
    api.get('/subjects', { params }).then((res) => res.data),
  getMy: () => api.get('/subjects/my').then((res) => res.data),
  getOne: (id: string) => api.get(`/subjects/${id}`).then((res) => res.data),
  create: (data: any) => api.post('/subjects', data).then((res) => res.data),
  update: (id: string, data: any) => api.put(`/subjects/${id}`, data).then((res) => res.data),
  assignFaculty: (id: string, facultyId: string | null) =>
    api.patch(`/subjects/${id}/assign-faculty`, { facultyId }).then((res) => res.data),
  remove: (id: string) => api.delete(`/subjects/${id}`).then((res) => res.data),
}

export const classroomsApi = {
  list: (params?: { status?: string; roomType?: string; building?: string; search?: string }) =>
    api.get('/classrooms', { params }).then((res) => res.data),
  getOne: (id: string) => api.get(`/classrooms/${id}`).then((res) => res.data),
  create: (data: any) => api.post('/classrooms', data).then((res) => res.data),
  update: (id: string, data: any) => api.put(`/classrooms/${id}`, data).then((res) => res.data),
  remove: (id: string) => api.delete(`/classrooms/${id}`).then((res) => res.data),
}

export const enrollmentsApi = {
  list: (params?: { program?: string; academicYear?: string; semester?: string; section?: string; status?: string; search?: string }) =>
    api.get('/enrollments', { params }).then((res) => res.data),
  listStudents: () => api.get('/enrollments/students').then((res) => res.data),
  getMy: () => api.get('/enrollments/my').then((res) => res.data),
  create: (data: any) => api.post('/enrollments', data).then((res) => res.data),
  update: (id: string, data: any) => api.put(`/enrollments/${id}`, data).then((res) => res.data),
  transferSection: (id: string, data: { newSection: string; reason?: string }) =>
    api.patch(`/enrollments/${id}/transfer`, data).then((res) => res.data),
  remove: (id: string) => api.delete(`/enrollments/${id}`).then((res) => res.data),
}

export const facultyApi = {
  list: (params?: { department?: string }) => api.get('/faculty', { params }).then((res) => res.data),
  getOne: (id: string) => api.get(`/faculty/${id}`).then((res) => res.data),
  getMyWorkload: () => api.get('/faculty/my/workload').then((res) => res.data),
}

export const timetableApi = {
  list: (params?: { academicYear?: string; program?: string; semester?: string; section?: string; faculty?: string; classroom?: string; weekday?: string; status?: string }) =>
    api.get('/timetable', { params }).then((res) => res.data),
  getMy: () => api.get('/timetable/my').then((res) => res.data),
  scanConflicts: () => api.get('/timetable/conflicts').then((res) => res.data),
  checkConflicts: (data: any) => api.post('/timetable/check-conflicts', data).then((res) => res.data),
  create: (data: any) => api.post('/timetable', data).then((res) => res.data),
  update: (id: string, data: any) => api.put(`/timetable/${id}`, data).then((res) => res.data),
  remove: (id: string) => api.delete(`/timetable/${id}`).then((res) => res.data),
}

export const attendanceApi = {
  // Sessions
  createSession: (data: any) => api.post('/attendance/sessions', data).then((res) => res.data),
  listSessions: (params?: { status?: string; facultyId?: string; subjectId?: string; classroomId?: string; programId?: string; section?: string }) =>
    api.get('/attendance/sessions', { params }).then((res) => res.data),
  getSession: (id: string) => api.get(`/attendance/sessions/${id}`).then((res) => res.data),
  startSession: (id: string) => api.post(`/attendance/sessions/${id}/start`).then((res) => res.data),
  pauseSession: (id: string) => api.post(`/attendance/sessions/${id}/pause`).then((res) => res.data),
  resumeSession: (id: string) => api.post(`/attendance/sessions/${id}/resume`).then((res) => res.data),
  endSession: (id: string, markUnmarkedAbsent = true) =>
    api.post(`/attendance/sessions/${id}/end`, { markUnmarkedAbsent }).then((res) => res.data),

  // Dynamic QR, GPS & Face Verification
  getQR: (sessionId: string) => api.get(`/attendance/sessions/${sessionId}/qr`).then((res) => res.data),
  verifyQR: (data: { sessionId?: string; qrPayload?: string; qrToken?: string }) =>
    api.post('/attendance/verify-qr', data).then((res) => res.data),
  verifyLocation: (data: { sessionId: string; latitude: number; longitude: number; accuracy: number; locationTimestamp: number }) =>
    api.post('/attendance/verify-location', data).then((res) => res.data),
  getFaceStatus: () => api.get('/attendance/face-status', { params: { _t: Date.now() } }).then((res) => res.data),
  enrollFace: (data: { descriptor: number[]; snapshot?: string }) =>
    api.post('/attendance/face-enroll', data).then((res) => res.data),
  verifyFace: (data: { sessionId?: string; descriptor: number[]; livenessPassed?: boolean; snapshot?: string }) =>
    api.post('/attendance/verify-face', data).then((res) => res.data),
  adminGetFaceStatus: (studentId: string) =>
    api.get(`/attendance/admin/faces/${studentId}`, { params: { _t: Date.now() } }).then((res) => res.data),
  adminUpdateFace: (studentId: string, data: { descriptor: number[]; snapshot?: string }) =>
    api.put(`/attendance/admin/faces/${studentId}`, data).then((res) => res.data),
  adminResetFace: (studentId: string) =>
    api.delete(`/attendance/admin/faces/${studentId}`).then((res) => res.data),
  markAttendance: (data: {
    sessionId: string
    qrToken?: string
    qrPassToken?: string
    facePassToken?: string
    latitude?: number
    longitude?: number
    accuracy?: number
    locationTimestamp?: number
    deviceFingerprint?: string
  }) => api.post('/attendance/mark', data).then((res) => res.data),

  // Student History & Summary
  getMyRecords: (params?: { subjectId?: string; status?: string; from?: string; to?: string }) =>
    api.get('/attendance/my-records', { params }).then((res) => res.data),
  getMySummary: () => api.get('/attendance/my-summary').then((res) => res.data),

  // Faculty Live Records & Corrections
  getSessionRecords: (sessionId: string) =>
    api.get(`/attendance/sessions/${sessionId}/records`).then((res) => res.data),
  manualMark: (data: { sessionId: string; studentId: string; status: string; reason: string }) =>
    api.post('/attendance/manual-mark', data).then((res) => res.data),
  correctRecord: (recordId: string, data: { newStatus: string; reason: string }) =>
    api.patch(`/attendance/records/${recordId}/correction`, data).then((res) => res.data),
  getFacultyHistory: (params?: { subjectId?: string; status?: string; from?: string; to?: string }) =>
    api.get('/attendance/faculty/history', { params }).then((res) => res.data),

  // Admin Overview, Reports & Audit Logs
  getAdminOverview: () => api.get('/attendance/admin/overview').then((res) => res.data),
  getAdminReports: () => api.get('/attendance/admin/reports').then((res) => res.data),
  getAuditLogs: (params?: { sessionId?: string; action?: string; limit?: number }) =>
    api.get('/attendance/admin/audit-logs', { params }).then((res) => res.data),
}

export interface AnalyticsFilterParams {
  academicYearId?: string
  semesterId?: string
  departmentId?: string
  programId?: string
  subjectId?: string
  section?: string
  from?: string
  to?: string
  riskLevel?: string
  page?: number
  limit?: number
}

export const analyticsApi = {
  getOverview: (params?: AnalyticsFilterParams) =>
    api.get('/analytics/overview', { params }).then((res) => res.data),
  getAttendanceTrends: (params?: AnalyticsFilterParams) =>
    api.get('/analytics/attendance-trends', { params }).then((res) => res.data),
  getDepartments: (params?: AnalyticsFilterParams) =>
    api.get('/analytics/departments', { params }).then((res) => res.data),
  getSubjects: (params?: AnalyticsFilterParams) =>
    api.get('/analytics/subjects', { params }).then((res) => res.data),
  getRiskDistribution: (params?: AnalyticsFilterParams) =>
    api.get('/analytics/risk-distribution', { params }).then((res) => res.data),
  getAbsenteeismPatterns: (params?: AnalyticsFilterParams) =>
    api.get('/analytics/absenteeism-patterns', { params }).then((res) => res.data),
  getThresholds: () => api.get('/analytics/thresholds').then((res) => res.data),
  updateThresholds: (data: Record<string, number>) =>
    api.put('/analytics/thresholds', data).then((res) => res.data),
}

export const aiApi = {
  getRiskStudents: (params?: AnalyticsFilterParams) =>
    api.get('/ai/risk-students', { params }).then((res) => res.data),
  getStudentRisk: (studentId: string, params?: AnalyticsFilterParams) =>
    api.get(`/ai/student-risk/${studentId}`, { params }).then((res) => res.data),
  runBatchPredict: (params?: AnalyticsFilterParams) =>
    api.post('/ai/predict', {}, { params }).then((res) => res.data),
  getPredictionHistory: (params?: { studentId?: string; limit?: number }) =>
    api.get('/ai/prediction-history', { params }).then((res) => res.data),
  getModelStatus: (benchmark = false) =>
    api.get('/ai/model-status', { params: { benchmark: benchmark ? 'true' : 'false' } }).then((res) => res.data),
  getForecast: (studentId: string, params?: AnalyticsFilterParams & { remainingClasses?: number }) =>
    api.get(`/ai/forecast/${studentId}`, { params }).then((res) => res.data),
  simulateAttendance: (data: {
    studentId?: string
    subjectId?: string
    remainingClassesOverride?: number
    mode: 'attend_all' | 'miss_next' | 'miss_n' | 'target_rate'
    missedFutureClasses?: number
    futureAttendancePercentage?: number
    requiredThreshold?: number
  }) => api.post('/ai/simulate-attendance', data).then((res) => res.data),
  chat: (data: { question: string; conversationId?: string }) =>
    api.post('/ai/chat', data).then((res) => res.data),
  listConversations: () => api.get('/ai/conversations').then((res) => res.data),
  getConversation: (id: string) => api.get(`/ai/conversations/${id}`).then((res) => res.data),
  deleteConversation: (id: string) => api.delete(`/ai/conversations/${id}`).then((res) => res.data),
  generateReport: (data: {
    reportType:
      | 'university'
      | 'department'
      | 'program'
      | 'subject'
      | 'student_risk'
      | 'faculty_overview'
      | 'monthly'
      | 'semester_prediction'
    format?: 'json' | 'csv' | 'xlsx' | 'pdf'
    filters?: AnalyticsFilterParams
  }) => api.post('/ai/reports/generate', data).then((res) => res.data),
  listReports: () => api.get('/ai/reports').then((res) => res.data),
  getReport: (id: string) => api.get(`/ai/reports/${id}`).then((res) => res.data),
  downloadReportBlob: (id: string, format: 'pdf' | 'xlsx' | 'csv' | 'json') =>
    api
      .get(`/ai/reports/${id}/download`, {
        params: { format },
        responseType: 'blob',
      })
      .then((res) => res.data as Blob),
  getRecommendations: (params?: AnalyticsFilterParams) =>
    api.get('/ai/recommendations', { params }).then((res) => res.data),
  getInsights: (params?: AnalyticsFilterParams) =>
    api.get('/ai/insights', { params }).then((res) => res.data),
}

export const notificationsApi = {
  list: (params?: {
    category?: string
    read?: 'true' | 'false'
    archived?: 'true' | 'false'
    search?: string
    sort?: 'newest' | 'oldest'
    page?: number
    limit?: number
  }) => api.get('/notifications', { params }).then((res) => res.data),
  unreadCount: () => api.get('/notifications/unread-count').then((res) => res.data),
  getOne: (id: string) => api.get(`/notifications/${id}`).then((res) => res.data),
  markRead: (id: string) => api.patch(`/notifications/${id}/read`).then((res) => res.data),
  markAllRead: () => api.patch('/notifications/read-all').then((res) => res.data),
  archive: (id: string) => api.patch(`/notifications/${id}/archive`).then((res) => res.data),
  remove: (id: string) => api.delete(`/notifications/${id}`).then((res) => res.data),
  clear: () => api.delete('/notifications/clear').then((res) => res.data),
}

export const announcementsApi = {
  list: (params?: { search?: string; targetType?: string; status?: string; pinned?: string }) =>
    api.get('/announcements', { params }).then((res) => res.data),
  getOne: (id: string) => api.get(`/announcements/${id}`).then((res) => res.data),
  create: (data: any) => api.post('/announcements', data).then((res) => res.data),
  update: (id: string, data: any) => api.put(`/announcements/${id}`, data).then((res) => res.data),
  remove: (id: string) => api.delete(`/announcements/${id}`).then((res) => res.data),
  acknowledge: (id: string) => api.post(`/announcements/${id}/acknowledge`).then((res) => res.data),
}

export const notificationPreferencesApi = {
  get: () => api.get('/notification-preferences').then((res) => res.data),
  update: (data: any) => api.put('/notification-preferences', data).then((res) => res.data),
  subscribePush: (sub: any) => api.post('/notification-preferences/push-subscribe', sub).then((res) => res.data),
  unsubscribePush: (endpoint?: string) =>
    api.delete('/notification-preferences/push-unsubscribe', { data: { endpoint } }).then((res) => res.data),
}

export const facultyNotificationsApi = {
  sendToClass: (data: any) => api.post('/faculty/notifications/send', data).then((res) => res.data),
}

export const adminNotificationsApi = {
  getAnalytics: () => api.get('/admin/notifications/analytics').then((res) => res.data),
  send: (data: any) => api.post('/admin/notifications/send', data).then((res) => res.data),
  schedule: (data: any) => api.post('/admin/notifications/schedule', data).then((res) => res.data),
  listScheduled: () => api.get('/admin/notifications/scheduled').then((res) => res.data),
  updateScheduled: (id: string, data: any) =>
    api.put(`/admin/notifications/scheduled/${id}`, data).then((res) => res.data),
  cancelScheduled: (id: string) => api.delete(`/admin/notifications/scheduled/${id}`).then((res) => res.data),
  processScheduled: () => api.post('/admin/notifications/process-scheduled').then((res) => res.data),
  runSmartReminders: () => api.post('/admin/notifications/run-smart-reminders').then((res) => res.data),
  getSmartSuggestions: () => api.get('/admin/notifications/smart-suggestions').then((res) => res.data),
}

export const correctionRequestsApi = {
  list: () => api.get('/attendance/correction-requests').then((res) => res.data),
  submit: (data: { sessionId: string; requestedStatus?: 'present' | 'late' | 'excused'; reason: string }) =>
    api.post('/attendance/correction-requests', data).then((res) => res.data),
  resolve: (id: string, data: { decision: 'approved' | 'rejected'; resolutionNote?: string }) =>
    api.patch(`/attendance/correction-requests/${id}/resolve`, data).then((res) => res.data),
}

// ─── Phase 6 APIs ─────────────────────────────────────────────────────────────

export interface Phase6ReportFilters {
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

export const reportsApi = {
  getAttendance: (params?: Phase6ReportFilters) =>
    api.get('/reports/attendance', { params }).then((res) => res.data),
  getStudentReportCard: (studentId: string) =>
    api.get(`/reports/student/${studentId}`).then((res) => res.data),
  getFacultyReport: (facultyId: string, params?: Phase6ReportFilters) =>
    api.get(`/reports/faculty/${facultyId}`, { params }).then((res) => res.data),
  getDepartmentReport: (departmentId: string, params?: Phase6ReportFilters) =>
    api.get(`/reports/department/${departmentId}`, { params }).then((res) => res.data),
  getUniversityReport: (params?: Phase6ReportFilters) =>
    api.get('/reports/university', { params }).then((res) => res.data),
  exportReport: (data: {
    scope: 'student' | 'faculty' | 'department' | 'program' | 'university' | 'report_card'
    format: 'pdf' | 'xlsx' | 'csv' | 'html' | 'json'
    filters?: Phase6ReportFilters
    title?: string
    studentId?: string
  }) => api.post('/reports/export', data).then((res) => res.data),
  listHistory: () => api.get('/reports/history').then((res) => res.data),
  getReport: (id: string) => api.get(`/reports/history/${id}`).then((res) => res.data),
  downloadReportBlob: (id: string, format: 'pdf' | 'xlsx' | 'csv' | 'html' | 'json') =>
    api
      .get(`/reports/history/${id}/download`, { params: { format }, responseType: 'blob' })
      .then((res) => res.data as Blob),
  listConfigs: () => api.get('/reports/configs').then((res) => res.data),
  createConfig: (data: any) => api.post('/reports/configs', data).then((res) => res.data),
  deleteConfig: (id: string) => api.delete(`/reports/configs/${id}`).then((res) => res.data),
}

export const auditLogsApi = {
  list: (params?: {
    search?: string
    from?: string
    to?: string
    actorId?: string
    role?: string
    action?: string
    targetEntity?: string
    outcome?: string
    page?: number
    limit?: number
  }) => api.get('/admin/audit-logs', { params }).then((res) => res.data),
  exportBlob: (format: 'csv' | 'json', params?: Record<string, any>) =>
    api
      .get('/admin/audit-logs/export', { params: { ...params, format }, responseType: 'blob' })
      .then((res) => res.data as Blob),
  purgeExpired: (data: { confirm: boolean; retentionDays?: number }) =>
    api.post('/admin/audit-logs/purge', data).then((res) => res.data),
}

export const guardianApi = {
  listStudents: () => api.get('/guardian/students').then((res) => res.data),
  requestLink: (data: { studentErpId: string; studentEmail: string; relationship?: string }) =>
    api.post('/guardian/links/request', data).then((res) => res.data),
  getStudentAttendance: (studentId: string) =>
    api.get(`/guardian/students/${studentId}/attendance`).then((res) => res.data),
  getStudentTimetable: (studentId: string) =>
    api.get(`/guardian/students/${studentId}/timetable`).then((res) => res.data),
  getAnnouncements: () => api.get('/guardian/announcements').then((res) => res.data),
}

export const studentGuardianApi = {
  list: () => api.get('/student/guardian-links').then((res) => res.data),
  decideConsent: (linkId: string, consent: 'granted' | 'revoked') =>
    api.post(`/student/guardian-links/${linkId}/consent`, { consent }).then((res) => res.data),
}

export const adminGuardianApi = {
  overview: () => api.get('/admin/guardians').then((res) => res.data),
  verifyGuardian: (id: string, status: 'verified' | 'rejected') =>
    api.patch(`/admin/guardians/${id}/verify`, { status }).then((res) => res.data),
  authorizeLink: (id: string, reason?: string) =>
    api.patch(`/admin/guardians/links/${id}/authorize`, { reason }).then((res) => res.data),
  revokeLink: (id: string, reason?: string) =>
    api.post(`/admin/guardians/links/${id}/revoke`, { reason }).then((res) => res.data),
}

export const publicSystemApi = {
  getConfig: () => api.get('/system/public-config').then((res) => res.data),
  listUniversities: () => api.get('/system/universities').then((res) => res.data),
}

export const adminOpsApi = {
  getSystemHealth: (snapshot = false) =>
    api.get('/admin/system-health', { params: { snapshot: snapshot ? 'true' : 'false' } }).then((res) => res.data),
  listJobs: () => api.get('/admin/jobs').then((res) => res.data),
  runJobNow: (jobKey: string) => api.post(`/admin/jobs/${jobKey}/run`).then((res) => res.data),
  updateJob: (jobKey: string, data: { enabled?: boolean; intervalMs?: number }) =>
    api.patch(`/admin/jobs/${jobKey}`, data).then((res) => res.data),
  listBackups: () => api.get('/admin/backups').then((res) => res.data),
  createBackup: (data?: { scope?: 'full' | 'academic' | 'attendance_audit'; note?: string }) =>
    api.post('/admin/backups', data || {}).then((res) => res.data),
  verifyBackup: (id: string) => api.post(`/admin/backups/${id}/verify`).then((res) => res.data),
  restoreBackup: (id: string, data: { confirmRestore: boolean; confirmationPhrase: string }) =>
    api.post(`/admin/backups/${id}/restore`, data).then((res) => res.data),
  consistencyCheck: () => api.get('/admin/backups/consistency-check').then((res) => res.data),
  exportDataBlob: () => api.get('/admin/backups/export-data', { responseType: 'blob' }).then((res) => res.data as Blob),
  archiveAcademicYear: (yearId: string, confirmArchive = true) =>
    api.post(`/admin/backups/archive-academic-year/${yearId}`, { confirmArchive }).then((res) => res.data),
  getSystemConfig: () => api.get('/admin/config').then((res) => res.data),
  updateSystemConfig: (data: any) => api.put('/admin/config', data).then((res) => res.data),
}

export default api
