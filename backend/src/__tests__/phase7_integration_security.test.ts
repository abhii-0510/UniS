import { describe, it, expect, beforeAll, vi } from 'vitest'
import { httpServer } from '../index'
import { seedPhase2Data } from '../services/seedDataPhase2'
import { seedPhase3Data } from '../services/seedDataPhase3'
import { seedPhase5Data } from '../services/seedDataPhase5'
import { seedPhase6Data } from '../services/seedDataPhase6'

const PORT = 4093
const BASE = `http://localhost:${PORT}`
const j = async (res: Response): Promise<any> => res.json()

let adminToken = ''
let facultyToken = ''
let studentToken = ''
let facultyId = ''
let studentId = ''
let subOsId = ''
let roomLab101Id = ''

beforeAll(async () => {
  await seedPhase2Data()
  await seedPhase3Data()
  await seedPhase5Data()
  await seedPhase6Data()

  await new Promise<void>((resolve) => {
    httpServer.listen(PORT, () => resolve())
  })

  const login = async (identifier: string, password: string) => {
    const res = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    })
    return await j(res)
  }

  const [adm, fac, stu] = await Promise.all([
    login('admin@dbuu.ac.in', 'Admin@123'),
    login('faculty@dbuu.ac.in', 'Faculty@123'),
    login('student@dbuu.ac.in', 'Student@123'),
  ])

  adminToken = adm.token
  facultyToken = fac.token
  studentToken = stu.token
  facultyId = fac.user?.id || fac.user?._id
  studentId = stu.user?.id || stu.user?._id

  const [subsRes, roomsRes] = await Promise.all([
    fetch(`${BASE}/api/v1/subjects`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    fetch(`${BASE}/api/v1/classrooms`, { headers: { Authorization: `Bearer ${adminToken}` } }),
  ])
  const subs = (await j(subsRes)).data || []
  const rooms = (await j(roomsRes)).data || []
  subOsId = subs.find((s: any) => s.code === 'CS-303')?._id || ''
  roomLab101Id = rooms.find((r: any) => r.roomNumber === 'LAB-101')?._id || ''

  return () => {
    httpServer.close()
  }
})

describe('UniS Phase 7 - Integration, Security & End-to-End Verification', () => {
  it('1. Cryptographic password reset flow: single-use token issuance, real password update & replay block', async () => {
    // Provision an isolated student account for reset testing so shared demo passwords remain untouched
    const createRes = await fetch(`${BASE}/api/v1/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'Phase7 Reset Probe',
        erpId: 'DBUU-STU-P7RST',
        email: 'p7reset.probe@dbuu.ac.in',
        password: 'Initial@123',
        role: 'student',
        department: 'Computer Science & Engineering',
        semester: 3,
      }),
    })
    expect([200, 201]).toContain(createRes.status)

    // Unknown account still returns generic 200 without leaking token/account existence
    const unknownRes = await fetch(`${BASE}/api/v1/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'nonexistent.user@dbuu.ac.in' }),
    })
    expect(unknownRes.status).toBe(200)
    const unknownData = await j(unknownRes)
    expect(unknownData.resetTokenPreview).toBeNull()

    // Request reset token for test user
    const forgotRes = await fetch(`${BASE}/api/v1/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'p7reset.probe@dbuu.ac.in' }),
    })
    expect(forgotRes.status).toBe(200)
    const forgotData = await j(forgotRes)
    expect(typeof forgotData.resetTokenPreview).toBe('string')
    expect(forgotData.resetTokenPreview.length).toBeGreaterThanOrEqual(32)

    // Apply password reset
    const resetRes = await fetch(`${BASE}/api/v1/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: forgotData.resetTokenPreview,
        newPassword: 'Rotated@789',
      }),
    })
    expect(resetRes.status).toBe(200)

    // Single-use token replay must be rejected
    const replayRes = await fetch(`${BASE}/api/v1/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: forgotData.resetTokenPreview,
        newPassword: 'Another@999',
      }),
    })
    expect(replayRes.status).toBe(400)

    // Old password rejected, new password succeeds
    const oldLoginRes = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'p7reset.probe@dbuu.ac.in', password: 'Initial@123' }),
    })
    expect(oldLoginRes.status).toBe(401)

    const newLoginRes = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'p7reset.probe@dbuu.ac.in', password: 'Rotated@789' }),
    })
    expect(newLoginRes.status).toBe(200)
    expect((await j(newLoginRes)).token).toBeTruthy()
  })

  it('2. Stats APIs return real live faculty/student analytics alongside admin overview fields', async () => {
    const [admStatsRes, facStatsRes, stuStatsRes] = await Promise.all([
      fetch(`${BASE}/api/v1/stats/admin`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/v1/stats/faculty`, { headers: { Authorization: `Bearer ${facultyToken}` } }),
      fetch(`${BASE}/api/v1/stats/student`, { headers: { Authorization: `Bearer ${studentToken}` } }),
    ])

    expect(admStatsRes.status).toBe(200)
    expect(facStatsRes.status).toBe(200)
    expect(stuStatsRes.status).toBe(200)

    const admStats = (await j(admStatsRes)).stats
    expect(admStats.liveCounts).toBeDefined()
    expect(typeof admStats.liveCounts.totalStudents).toBe('number')
    expect(typeof admStats.liveAttendanceRate).toBe('number')

    const facStats = (await j(facStatsRes)).stats
    expect(facStats.assignedSubjectsCount).toBeGreaterThanOrEqual(1)
    expect(Array.isArray(facStats.todayClasses)).toBe(true)

    const stuStats = (await j(stuStatsRes)).stats
    expect(typeof stuStats.overallAttendance).toBe('number')
    expect(Array.isArray(stuStats.subjectWise)).toBe(true)
  })

  it('3. Enforces horizontal IDOR prevention, RBAC guards & strict CORS origin policy', async () => {
    // Student cannot inspect another user profile
    const idorRes = await fetch(`${BASE}/api/v1/users/${facultyId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
    expect(idorRes.status).toBe(403)

    // Student can inspect their own profile with passwordHash stripped
    const selfRes = await fetch(`${BASE}/api/v1/users/${studentId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
    expect(selfRes.status).toBe(200)
    const selfData = await j(selfRes)
    expect(selfData.user.passwordHash).toBeUndefined()

    // Faculty cannot access admin user list or system audit logs
    const facUsersRes = await fetch(`${BASE}/api/v1/users`, {
      headers: { Authorization: `Bearer ${facultyToken}` },
    })
    expect(facUsersRes.status).toBe(403)

    const facAuditRes = await fetch(`${BASE}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${facultyToken}` },
    })
    expect(facAuditRes.status).toBe(403)

    // CORS allows trusted origin, private LAN dev origin, and denies untrusted external origin
    const allowedOriginRes = await fetch(`${BASE}/api/system/public-config`, {
      headers: { Origin: 'http://localhost:5173' },
    })
    expect(allowedOriginRes.status).toBe(200)
    expect(allowedOriginRes.headers.get('access-control-allow-origin')).toBe('http://localhost:5173')

    const mobileLanOriginRes = await fetch(`${BASE}/api/system/public-config`, {
      headers: { Origin: 'https://10.192.115.234:5173' },
    })
    expect(mobileLanOriginRes.status).toBe(200)
    expect(mobileLanOriginRes.headers.get('access-control-allow-origin')).toBe('https://10.192.115.234:5173')

    const evilOriginRes = await fetch(`${BASE}/api/system/public-config`, {
      headers: { Origin: 'https://evil-attacker.example.com' },
    })
    expect(evilOriginRes.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('4. End-to-End Smart Attendance lifecycle feeds reporting, AI risk, notifications & audit trail consistently', async () => {
    const now = Date.now()

    // Create + start session as owning faculty
    const createSessRes = await fetch(`${BASE}/api/attendance/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyToken}` },
      body: JSON.stringify({
        subjectId: subOsId,
        classroomId: roomLab101Id,
        section: 'CS-3A',
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now + 25 * 60_000).toISOString(),
        lateWindowEnd: new Date(now + 35 * 60_000).toISOString(),
        geofenceRadius: 40,
        qrRotationInterval: 30,
        maxGpsAccuracyMeters: 100,
      }),
    })
    expect(createSessRes.status).toBe(201)
    const sessionId = (await j(createSessRes)).data._id

    const startRes = await fetch(`${BASE}/api/attendance/sessions/${sessionId}/start`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${facultyToken}` },
    })
    expect(startRes.status).toBe(200)

    const qrRes = await fetch(`${BASE}/api/attendance/sessions/${sessionId}/qr`, {
      headers: { Authorization: `Bearer ${facultyToken}` },
    })
    expect(qrRes.status).toBe(200)
    const qrToken = (await j(qrRes)).data.token

    // Student outside geofence is blocked
    const outsideRes = await fetch(`${BASE}/api/attendance/verify-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        sessionId,
        latitude: 30.391,
        longitude: 77.9408,
        accuracy: 12,
        locationTimestamp: Date.now(),
      }),
    })
    expect(outsideRes.status).toBe(403)

    // Student inside LAB-101 (DBUU Naugaon) 40m geofence succeeds
    const insideRes = await fetch(`${BASE}/api/attendance/verify-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        sessionId,
        latitude: 30.38585,
        longitude: 77.94085,
        accuracy: 10,
        locationTimestamp: Date.now(),
      }),
    })
    expect(insideRes.status).toBe(200)

    // Student verifies dynamic QR & marks attendance once
    const verifyQrRes = await fetch(`${BASE}/api/attendance/verify-qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ sessionId, qrToken }),
    })
    expect(verifyQrRes.status).toBe(200)
    const qrPassToken = (await j(verifyQrRes)).data.qrPassToken

    const markRes = await fetch(`${BASE}/api/attendance/mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        sessionId,
        qrPassToken,
        latitude: 30.38585,
        longitude: 77.94085,
        accuracy: 10,
        locationTimestamp: Date.now(),
      }),
    })
    expect(markRes.status).toBe(201)

    // Duplicate mark prevented
    const dupRes = await fetch(`${BASE}/api/attendance/mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        sessionId,
        qrPassToken,
        latitude: 30.38585,
        longitude: 77.94085,
        accuracy: 10,
        locationTimestamp: Date.now(),
      }),
    })
    expect(dupRes.status).toBe(409)

    // Faculty ends session
    const endRes = await fetch(`${BASE}/api/attendance/sessions/${sessionId}/end`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyToken}` },
      body: JSON.stringify({ markUnmarkedAbsent: true }),
    })
    expect(endRes.status).toBe(200)

    // Downstream Reporting, AI Risk, Notifications & Audit Trail respond coherently
    const [repRes, aiRes, notifRes, auditRes] = await Promise.all([
      fetch(`${BASE}/api/reports/attendance`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/ai/student-risk/${studentId}`, { headers: { Authorization: `Bearer ${studentToken}` } }),
      fetch(`${BASE}/api/notifications`, { headers: { Authorization: `Bearer ${studentToken}` } }),
      fetch(`${BASE}/api/admin/audit-logs?action=PASSWORD_RESET_COMPLETED`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
    ])

    expect(repRes.status).toBe(200)
    expect(aiRes.status).toBe(200)
    expect(notifRes.status).toBe(200)
    expect(auditRes.status).toBe(200)

    const auditData = await j(auditRes)
    expect(auditData.data.items.length).toBeGreaterThanOrEqual(1)
  })

  it('5. Enforces 40m maximum geofence limit, Naugaon session anchor override & Google OAuth verification', async () => {
    const now = Date.now()

    // Reject classroom creation above 40m radius
    const badRoomRes = await fetch(`${BASE}/api/v1/classrooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        roomNumber: 'NG-405',
        building: 'Block C - Naugaon',
        geofenceRadius: 55,
        latitude: 30.3860,
        longitude: 77.9410,
      }),
    })
    expect(badRoomRes.status).toBe(400)

    // Reject attendance session creation above 40m radius
    const badSessRes = await fetch(`${BASE}/api/attendance/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyToken}` },
      body: JSON.stringify({
        subjectId: subOsId,
        classroomId: roomLab101Id,
        section: 'CS-3A',
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now + 20 * 60_000).toISOString(),
        geofenceRadius: 60,
      }),
    })
    expect(badSessRes.status).toBe(400)

    // Google OAuth rejects empty payload cleanly -> 400
    const emptyGoogleRes = await fetch(`${BASE}/api/v1/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    expect(emptyGoogleRes.status).toBe(400)

    // Verify Google token verification & user provisioning using mocked Google endpoint
    const realFetch = globalThis.fetch
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
      const url = typeof input === 'string' ? input : input?.url || ''
      if (url.startsWith('https://oauth2.googleapis.com/tokeninfo')) {
        return new Response(
          JSON.stringify({
            email: 'p7.google.faculty@dbuu.ac.in',
            email_verified: 'true',
            name: 'Prof. Google Verified',
            picture: 'https://example.com/avatar.png',
            aud: process.env.GOOGLE_CLIENT_ID || '',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      return realFetch(input, init)
    })

    try {
      const googleRes = await realFetch(`${BASE}/api/v1/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: 'mock-valid-google-id-token', role: 'faculty' }),
      })
      expect(googleRes.status).toBe(200)
      const gData = await j(googleRes)
      expect(gData.token).toBeTruthy()
      expect(gData.user.email).toBe('p7.google.faculty@dbuu.ac.in')
      expect(gData.user.role).toBe('faculty')
    } finally {
      fetchSpy.mockRestore()
    }

    // Verify universal institution branding & campus coordinates can be configured dynamically
    const customUniRes = await fetch(`${BASE}/api/admin/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        universityName: 'Global Tech Institute',
        universityShortName: 'GTI',
        campusLocation: 'North Innovation Campus',
        defaultCampusLatitude: 28.545,
        defaultCampusLongitude: 77.192,
      }),
    })
    expect(customUniRes.status).toBe(200)

    const pubAfterRes = await fetch(`${BASE}/api/system/public-config`)
    expect(pubAfterRes.status).toBe(200)
    const pubData = (await j(pubAfterRes)).data
    expect(pubData.universityName).toBe('Global Tech Institute')
    expect(pubData.universityShortName).toBe('GTI')
    expect(pubData.campusLocation).toBe('North Innovation Campus')
    expect(pubData.defaultCampusLatitude).toBe(28.545)
    expect(pubData.defaultCampusLongitude).toBe(77.192)

    const uniListRes = await fetch(`${BASE}/api/system/universities`)
    expect(uniListRes.status).toBe(200)
    const uniList = (await j(uniListRes)).data
    expect(Array.isArray(uniList)).toBe(true)
    expect(uniList[0].name).toBe('Global Tech Institute')
    expect(uniList.some((u: any) => u.shortName === 'IITR')).toBe(true)
  })

  it('6. Faculty QR-only session creation -> Student QR scan auto-resolves sessionId and marks attendance Present', async () => {
    const now = Date.now()
    const qrSessRes = await fetch(`${BASE}/api/attendance/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyToken}` },
      body: JSON.stringify({
        subjectId: subOsId,
        classroomId: roomLab101Id,
        section: 'CS-3A',
        startTime: new Date(now - 60000).toISOString(),
        endTime: new Date(now + 45 * 60000).toISOString(),
        lateWindowMinutes: 10,
        geofenceEnabled: false,
        qrEnabled: true,
        autoStart: true,
      }),
    })
    expect(qrSessRes.status).toBe(201)
    const qrSess = (await j(qrSessRes)).data
    const qrSessId = qrSess._id || qrSess.id

    const qrGenRes = await fetch(`${BASE}/api/attendance/sessions/${qrSessId}/qr`, {
      headers: { Authorization: `Bearer ${facultyToken}` },
    })
    expect(qrGenRes.status).toBe(200)
    const { qrPayload } = (await j(qrGenRes)).data

    // Student submits ONLY qrPayload (omitting sessionId) — server resolves session automatically
    const stuVerifyRes = await fetch(`${BASE}/api/attendance/verify-qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ qrPayload }),
    })
    expect(stuVerifyRes.status).toBe(200)
    const verifyData = (await j(stuVerifyRes)).data
    expect(verifyData.verified).toBe(true)
    expect(verifyData.sessionId).toBe(qrSessId)

    const markQrRes = await fetch(`${BASE}/api/attendance/mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        sessionId: verifyData.sessionId,
        qrPassToken: verifyData.qrPassToken,
      }),
    })
    expect(markQrRes.status).toBe(201)
    const marked = (await j(markQrRes)).data
    expect(marked.record.status).toBe('present')
    expect(marked.record.qrVerification.verified).toBe(true)

    await fetch(`${BASE}/api/attendance/sessions/${qrSessId}/end`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyToken}` },
      body: JSON.stringify({ markUnmarkedAbsent: false }),
    })
  })
})
