// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts')
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div style={{ width: 480, height: 220 }}>{children}</div>
    ),
  }
})

import { AdminDashboard } from '../modules/admin/AdminDashboard'
import { StudentTimetable } from '../modules/student/StudentTimetable'
import { AppErrorBoundary } from '../shared/ui/AppErrorBoundary'
import { LoginPage } from '../modules/auth/LoginPage'
import { StudentMarkAttendancePage } from '../modules/student/StudentMarkAttendancePage'
import { AuthProvider } from '../modules/auth/AuthContext'
import { NotificationProvider } from '../modules/notifications/NotificationContext'
import { SystemConfigProvider } from '../modules/system/SystemConfigContext'
import { TopBar } from '../shared/ui/TopBar'
import { FaceVerificationCard } from '../shared/attendance/FaceVerificationCard'
import {
  resolveApiOrigin,
  universityApi,
  analyticsApi,
  attendanceApi,
  aiApi,
  usersApi,
  timetableApi,
  publicSystemApi,
} from '../services/api'

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as any
  }
  if (!window.localStorage || typeof window.localStorage.removeItem !== 'function') {
    const store = new Map<string, string>()
    const memoryStorage: Storage = {
      get length() {
        return store.size
      },
      clear() {
        store.clear()
      },
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      key(index: number) {
        return Array.from(store.keys())[index] ?? null
      },
      removeItem(key: string) {
        store.delete(key)
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
    }
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: memoryStorage,
    })
  }
})

describe('UniS Phase 7 UI Integration & Reliability Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('AdminDashboard renders live backend KPIs and seed indicator instead of hardcoded Phase 1 static numbers', async () => {
    vi.spyOn(universityApi, 'getOverview').mockResolvedValue({
      success: true,
      data: {
        totalStudents: 342,
        totalFaculty: 29,
        totalDepartments: 6,
        totalPrograms: 8,
        totalSubjects: 24,
        totalClassrooms: 14,
      },
    })

    vi.spyOn(analyticsApi, 'getOverview').mockResolvedValue({
      success: true,
      data: {
        kpis: {
          averageUniversityAttendance: 84.5,
          totalStudentsAnalyzed: 342,
        },
        weeklyPatterns: [
          { shortDay: 'Mon', attendanceRate: 86 },
          { shortDay: 'Tue', attendanceRate: 83 },
        ],
        includesSeedData: true,
        dataSource: 'hybrid-memory',
      },
    })

    vi.spyOn(attendanceApi, 'getAdminOverview').mockResolvedValue({
      success: true,
      data: {
        overallAttendanceRate: 84.5,
        activeSessionsCount: 1,
        totalRecordsCount: 120,
      },
    })

    vi.spyOn(attendanceApi, 'listSessions').mockResolvedValue({
      success: true,
      data: [
        {
          _id: 'sess-live-1',
          sessionCode: 'CS-303-L1',
          section: 'CS-3A',
          status: 'active',
          presentCount: 24,
          subjectId: { code: 'CS-303', name: 'Operating Systems' },
          classroomId: { roomNumber: 'LAB-101' },
        },
      ],
    })

    vi.spyOn(aiApi, 'getRiskStudents').mockResolvedValue({
      success: true,
      data: {
        distribution: { LOW: 280, MEDIUM: 56, HIGH: 4, CRITICAL: 2 },
        students: [],
      },
    })

    vi.spyOn(usersApi, 'listUsers').mockResolvedValue({
      success: true,
      users: [
        {
          id: 'u-live-1',
          name: 'Dr. Kavita Rawat',
          erpId: 'DBUU-FAC-209',
          role: 'faculty',
          department: 'Computer Science & Engineering',
          status: 'active',
        },
      ],
    })

    render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('342')).toBeTruthy()
    })

    expect(screen.getByText('29')).toBeTruthy()
    expect(screen.getByText('14')).toBeTruthy()
    expect(screen.getByText('84.5%')).toBeTruthy()
    expect(screen.getByText('1 Active Attendance Session')).toBeTruthy()
    expect(screen.getByText('Dr. Kavita Rawat')).toBeTruthy()
    expect(screen.getByText(/Includes Campus Seed Data/i)).toBeTruthy()

    // Ensure Phase 1 fake constants no longer appear
    expect(screen.queryByText('1,248')).toBeNull()
    expect(screen.queryByText('92.6%')).toBeNull()
    expect(screen.queryByText('Computer Networks (IT-5A)')).toBeNull()
  })

  it('StudentTimetable renders live backend schedule slots and clean empty weekday states', async () => {
    vi.spyOn(timetableApi, 'getMy').mockResolvedValue({
      success: true,
      data: [
        {
          _id: 'tt-1',
          weekday: 'Monday',
          startTime: '09:00',
          endTime: '10:00',
          section: 'CS-3A',
          subject: { code: 'CS-301', name: 'Database Management Systems' },
          faculty: { name: 'Prof. Ananya Sen' },
          classroom: { roomNumber: 'A-204', building: 'Academic Block A' },
        },
      ],
    })

    render(
      <MemoryRouter>
        <StudentTimetable />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Database Management Systems')).toBeTruthy()
    })
    expect(screen.getByText(/A-204/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Tuesday' }))
    expect(screen.getByText('No scheduled classes on Tuesday.')).toBeTruthy()
  })

  it('AppErrorBoundary catches runtime rendering errors and exposes reload recovery button', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

    function CrashingWidget(): null {
      throw new Error('Simulated widget failure')
    }

    render(
      <AppErrorBoundary>
        <CrashingWidget />
      </AppErrorBoundary>
    )

    expect(screen.getByText('Something went wrong')).toBeTruthy()
    expect(screen.getByText('Simulated widget failure')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Reload UniS Portal/i })).toBeTruthy()

    spy.mockRestore()
  })

  it('LoginPage renders Glass UI with Continue with Google and interactive Select University dropdown', async () => {
    window.localStorage.removeItem('unis_selected_university')
    vi.spyOn(publicSystemApi, 'getConfig').mockResolvedValue({
      success: true,
      data: { googleClientId: '' },
    })
    vi.spyOn(publicSystemApi, 'listUniversities').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'dbuu-dehradun',
          name: 'Dev Bhoomi Uttarakhand University',
          shortName: 'DBUU',
          campusLocation: 'Naugaon, Manduwala, Dehradun, Uttarakhand',
          latitude: 30.3837,
          longitude: 77.933,
        },
        {
          id: 'iit-roorkee',
          name: 'Indian Institute of Technology Roorkee',
          shortName: 'IITR',
          campusLocation: 'Roorkee, Uttarakhand',
          latitude: 29.8663,
          longitude: 77.8962,
        },
      ],
    })

    render(
      <MemoryRouter>
        <SystemConfigProvider>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </SystemConfigProvider>
      </MemoryRouter>
    )

    expect(screen.queryByText(/Dev Bhoomi/i)).toBeNull()
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeTruthy()
    expect(screen.getByAltText(/UniS/i).getAttribute('src')).toBe('/unis-logo.png')
    expect(screen.queryByText(/Demo Quick Sign-in/i)).toBeNull()
    expect(screen.queryByText(/17-Step Demo Guide/i)).toBeNull()
    expect(screen.getByPlaceholderText('Enter email, ERP ID, or full name')).toBeTruthy()

    const selectorBtn = await screen.findByRole('button', { name: /Select University/i })
    fireEvent.click(selectorBtn)

    expect(await screen.findByRole('option', { name: /Dev Bhoomi Uttarakhand University/i })).toBeTruthy()
    const iitrOption = await screen.findByRole('option', { name: /Indian Institute of Technology Roorkee/i })
    fireEvent.click(iitrOption)

    await waitFor(() => {
      expect(screen.getAllByText('Indian Institute of Technology Roorkee').length).toBeGreaterThanOrEqual(2)
    })
  })

  it('StudentMarkAttendancePage scans Faculty QR payload, resolves session, and marks attendance Present', async () => {
    vi.spyOn(attendanceApi, 'listSessions').mockResolvedValue({ success: true, data: [] })
    vi.spyOn(attendanceApi, 'getFaceStatus').mockResolvedValue({
      success: true,
      data: { enrolled: false },
    })
    const verifySpy = vi.spyOn(attendanceApi, 'verifyQR').mockResolvedValue({
      success: true,
      data: {
        verified: true,
        sessionId: 'sess-qr-1',
        qrPassToken: 'pass-tok-1',
        session: {
          _id: 'sess-qr-1',
          sessionCode: 'ATT-QR-001',
          section: 'CS-3A',
          status: 'active',
          geofenceEnabled: false,
          qrEnabled: true,
          endTime: new Date(Date.now() + 30 * 60000).toISOString(),
          lateWindowEnd: new Date(Date.now() + 40 * 60000).toISOString(),
          subjectId: { code: 'CS-303', name: 'Operating Systems' },
          classroomId: { roomNumber: 'LAB-101', building: 'Block B' },
          facultyId: { name: 'Prof. Ananya Sen' },
        },
      },
    })
    const markSpy = vi.spyOn(attendanceApi, 'markAttendance').mockResolvedValue({
      success: true,
      data: {
        message: 'Attendance verified and confirmed (Present).',
        record: {
          _id: 'rec-qr-1',
          status: 'present',
          markedAt: new Date().toISOString(),
          verificationStatus: 'normal',
          qrVerification: { verified: true },
        },
      },
    })

    render(
      <MemoryRouter>
        <StudentMarkAttendancePage />
      </MemoryRouter>
    )

    const toggleManualBtn = await screen.findByRole('button', { name: /Enter QR Token/i })
    expect(screen.queryByRole('button', { name: /Scan QR Image/i })).toBeNull()
    expect(document.querySelector('input[type="file"]')).toBeNull()
    const videoEl = document.querySelector('video')
    expect(videoEl).toBeTruthy()
    expect(videoEl?.className).not.toContain('hidden')

    fireEvent.click(toggleManualBtn)

    const tokenInput = screen.getByPlaceholderText(/Paste copied Faculty QR payload/i)
    fireEvent.change(tokenInput, { target: { value: '{"v":3,"sid":"sess-qr-1","tok":"abc"}' } })
    fireEvent.click(screen.getByRole('button', { name: /Verify QR/i }))

    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledWith({
        sessionId: undefined,
        qrPayload: '{"v":3,"sid":"sess-qr-1","tok":"abc"}',
      })
      expect(markSpy).toHaveBeenCalledWith({
        sessionId: 'sess-qr-1',
        qrPassToken: 'pass-tok-1',
        latitude: undefined,
        longitude: undefined,
        accuracy: undefined,
        locationTimestamp: undefined,
      })
      expect(screen.getByText(/Attendance Recorded/i)).toBeTruthy()
    })
  })

  it('resolveApiOrigin routes LAN phone origins through same-origin Vite proxy instead of localhost:4000', () => {
    const originalLocation = window.location
    try {
      expect(resolveApiOrigin()).toBe('http://localhost:4000')

      Object.defineProperty(window, 'location', {
        configurable: true,
        value: { ...originalLocation, hostname: '10.192.115.234', origin: 'https://10.192.115.234:5173' },
      })
      expect(resolveApiOrigin()).toBe('')
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      })
    }
  })

  it('TopBar omits the feature highlight header and quick Role switcher bar', async () => {
    vi.spyOn(publicSystemApi, 'getConfig').mockResolvedValue({ success: true, data: {} })
    vi.spyOn(publicSystemApi, 'listUniversities').mockResolvedValue({ success: true, data: [] })

    render(
      <MemoryRouter>
        <SystemConfigProvider>
          <AuthProvider>
            <NotificationProvider>
              <TopBar
                onMobileMenuClick={() => {}}
                user={{
                  id: 'u-stu-1',
                  erpId: 'DBUU-STU-501',
                  email: 'student@dbuu.ac.in',
                  name: 'Test Student',
                  role: 'student',
                }}
              />
            </NotificationProvider>
          </AuthProvider>
        </SystemConfigProvider>
      </MemoryRouter>
    )

    expect(screen.queryByText('Geo-Fencing')).toBeNull()
    expect(screen.queryByText('Classroom Hub')).toBeNull()
    expect(screen.queryByText('Smart Reports')).toBeNull()
    expect(screen.queryByText('Role:')).toBeNull()
    expect(screen.getByText('Test Student')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Notifications/i })).toBeTruthy()
  })

  it('FaceVerificationCard automatically detects face and verifies without pressing a manual capture button', async () => {
    vi.spyOn(attendanceApi, 'getFaceStatus').mockResolvedValue({
      success: true,
      data: {
        enrolled: true,
        enrolledAt: new Date().toISOString(),
        descriptorDimensions: 64,
        hasSnapshot: false,
        snapshot: '',
        lockedForStudent: true,
      },
    })
    const verifySpy = vi.spyOn(attendanceApi, 'verifyFace').mockResolvedValue({
      success: true,
      data: {
        verified: true,
        facePassToken: 'auto-face-token-123',
        confidenceScore: 96,
        autoEnrolled: false,
      },
    })
    const onVerifiedSpy = vi.fn()

    const stopTrackSpy = vi.fn()
    const origMediaDevices = navigator.mediaDevices
    const origGetContext = HTMLCanvasElement.prototype.getContext
    const origToDataUrl = HTMLCanvasElement.prototype.toDataURL
    const origPlay = HTMLMediaElement.prototype.play
    const readyDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'readyState')
    const widthDesc = Object.getOwnPropertyDescriptor(HTMLVideoElement.prototype, 'videoWidth')
    const heightDesc = Object.getOwnPropertyDescriptor(HTMLVideoElement.prototype, 'videoHeight')

    let frameCounter = 0
    try {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: vi.fn().mockResolvedValue({
            getTracks: () => [{ stop: stopTrackSpy }],
          }),
        },
      })
      Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { configurable: true, get: () => 4 })
      Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 640 })
      Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get: () => 480 })
      HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined)
      HTMLCanvasElement.prototype.toDataURL = vi.fn().mockReturnValue('data:image/jpeg;base64,ZmFrZQ==')
      HTMLCanvasElement.prototype.getContext = vi.fn().mockImplementation(() => ({
        drawImage: vi.fn(),
        getImageData: (_sx: number, _sy: number, sw: number, sh: number) => {
          frameCounter += 1
          const data = new Uint8ClampedArray(sw * sh * 4)
          for (let y = 0; y < sh; y++) {
            for (let x = 0; x < sw; x++) {
              const p = (y * sw + x) * 4
              // Textured skin-toned portrait pattern with alternating facial feature bands & slight live delta
              const band = (y + x) % 4 === 0 ? 40 : 0
              const delta = (frameCounter % 3) * 4
              data[p] = 190 - band + delta
              data[p + 1] = 142 - band + delta
              data[p + 2] = 118 - band
              data[p + 3] = 255
            }
          }
          return { data } as ImageData
        },
      })) as any

      render(
        <FaceVerificationCard
          sessionId="sess-face-auto"
          required
          verifiedResult={null}
          onVerified={onVerifiedSpy}
        />
      )

      const startBtn = await screen.findByRole('button', { name: /Verify Live Face/i })
      fireEvent.click(startBtn)

      // No manual capture / okay button should appear while auto-detect runs
      expect(screen.queryByRole('button', { name: /Capture & Verify Match/i })).toBeNull()
      expect(screen.queryByRole('button', { name: /Register & Verify Face/i })).toBeNull()

      await waitFor(
        () => {
          expect(verifySpy).toHaveBeenCalledTimes(1)
          expect(onVerifiedSpy).toHaveBeenCalledWith({
            facePassToken: 'auto-face-token-123',
            confidenceScore: 96,
            autoEnrolled: false,
          })
          expect(stopTrackSpy).toHaveBeenCalled()
        },
        { timeout: 4000 }
      )
    } finally {
      if (origMediaDevices) {
        Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: origMediaDevices })
      }
      HTMLCanvasElement.prototype.getContext = origGetContext
      HTMLCanvasElement.prototype.toDataURL = origToDataUrl
      HTMLMediaElement.prototype.play = origPlay
      if (readyDesc) Object.defineProperty(HTMLMediaElement.prototype, 'readyState', readyDesc)
      if (widthDesc) Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', widthDesc)
      if (heightDesc) Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', heightDesc)
    }
  })
})
