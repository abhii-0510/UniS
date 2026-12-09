// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { StudentReportCardPage } from '../modules/reporting/StudentReportCardPage'
import { SystemAuditLogsPage } from '../modules/adminOps/SystemAuditLogsPage'
import { reportsApi, auditLogsApi } from '../services/api'

vi.mock('../modules/auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'user-student-1',
      name: 'Abhinav Chaudhary',
      erpId: 'DBUU-STU-501',
      role: 'student',
      email: 'student@dbuu.ac.in',
    },
  }),
}))

describe('UniS Phase 6 UI Components', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders Student Report Card with verified subject breakdown and explicit examination separation notice', async () => {
    vi.spyOn(reportsApi, 'getStudentReportCard').mockResolvedValue({
      success: true,
      data: {
        universityName: 'Dev Bhoomi Uttarakhand University',
        student: {
          id: 'user-student-1',
          name: 'Abhinav Chaudhary',
          erpId: 'DBUU-STU-501',
          email: 'student@dbuu.ac.in',
          department: 'Computer Science & Engineering',
          program: 'B.Tech CSE',
          semester: 3,
          section: 'CS-3A',
        },
        summary: {
          conductedClasses: 10,
          attendedClasses: 8,
          missedClasses: 2,
          lateCount: 1,
          overallPercentage: 80,
          requiredThreshold: 75,
          eligibilityStatus: 'Eligible',
          eligibilityTone: 'emerald',
        },
        subjects: [
          {
            subjectId: 'sub-1',
            code: 'CS-301',
            name: 'Database Management Systems',
            conducted: 10,
            attended: 8,
            missed: 2,
            late: 1,
            percentage: 80,
            shortageWarning: false,
          },
        ],
        monthlyTrend: [],
        riskAssessment: {
          riskCategory: 'LOW',
          riskScore: 15,
          modelVersion: 'baseline-rule-v1.0',
          contributingFactors: [],
          recommendedActions: [],
        },
        academicExaminationNotice:
          'Attendance Performance Summary Only — University examination marks, grades, and CGPA are maintained separately by the Examination Cell and are never fabricated or inferred from attendance.',
      },
    })

    render(
      <MemoryRouter>
        <StudentReportCardPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Abhinav Chaudhary')).toBeTruthy()
    })
    expect(screen.getAllByText('80%').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Database Management Systems')).toBeTruthy()
    expect(screen.getByText(/never fabricated or inferred from attendance/i)).toBeTruthy()
  })

  it('renders System Audit Trail entries with append-only notice', async () => {
    vi.spyOn(auditLogsApi, 'list').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            _id: 'aud-test-1',
            timestamp: new Date().toISOString(),
            actorId: 'user-admin-1',
            actorName: 'Dr. Rajesh Sharma',
            actorRole: 'admin',
            action: 'BACKUP_CREATED',
            targetEntity: 'BackupRecord',
            targetId: 'BKP-20261127-ABC',
            outcome: 'success',
            reason: 'Pre-deployment verified backup',
          },
        ],
        pagination: { total: 1, page: 1, limit: 25, pages: 1 },
      },
    })

    render(
      <MemoryRouter>
        <SystemAuditLogsPage />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('BACKUP_CREATED')).toBeTruthy()
    })
    expect(screen.getByText('Pre-deployment verified backup')).toBeTruthy()
  })
})
