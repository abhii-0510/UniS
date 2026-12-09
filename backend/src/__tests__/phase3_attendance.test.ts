import { describe, it, expect, beforeAll } from 'vitest'
import { io as ioClient, Socket } from 'socket.io-client'
import { httpServer } from '../index'
import { seedPhase2Data } from '../services/seedDataPhase2'
import { seedPhase3Data } from '../services/seedDataPhase3'
import { haversineDistance } from '../shared/utils/haversine'
import { attendanceEngine, sha256 } from '../services/attendanceEngine.service'

const PORT = 4097
const BASE = `http://localhost:${PORT}`
const j = async (res: Response): Promise<any> => res.json()

let adminToken = ''
let facultyAnanyaToken = ''
let facultyVikramToken = ''
let studentAbhinavToken = '' // Enrolled in BTECH-CSE Sem 3 CS-3A
let studentRohanToken = ''   // Not enrolled in CS-3A (ME Sem 5)

beforeAll(async () => {
  await seedPhase2Data()
  await seedPhase3Data()
  await new Promise<void>((resolve) => {
    httpServer.listen(PORT, () => resolve())
  })

  const login = async (identifier: string, password: string) => {
    const res = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    })
    const data = await j(res)
    return data.token
  }

  adminToken = await login('admin@dbuu.ac.in', 'Admin@123')
  facultyAnanyaToken = await login('faculty@dbuu.ac.in', 'Faculty@123')
  facultyVikramToken = await login('v.joshi@dbuu.ac.in', 'Faculty@123')
  studentAbhinavToken = await login('student@dbuu.ac.in', 'Student@123')

  // Activate Rohan or create temp non-enrolled student
  const createStu = await fetch(`${BASE}/api/v1/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: 'Unenrolled Test Student',
      erpId: 'DBUU-STU-P3UNENR',
      email: 'unenrolled.p3@dbuu.ac.in',
      password: 'Password@123',
      role: 'student',
      department: 'Mechanical Engineering',
      semester: 5,
    }),
  })
  if (createStu.status === 201) {
    studentRohanToken = await login('unenrolled.p3@dbuu.ac.in', 'Password@123')
  }

  return () => {
    httpServer.close()
  }
})

describe('UniS Phase 3 - Smart Attendance Engine (GPS Geofencing, Dynamic QR, Anti-Proxy, Socket Auth & Audit)', () => {
  let subOs: any
  let subDsa: any
  let roomA204: any
  let roomLab101: any
  let liveSessionId = ''
  let activeQrToken = ''

  it('1. Haversine formula computes accurate Earth-radius (6371km) proximity', () => {
    // Classroom A-204 at (30.3165, 78.0322)
    const sameSpot = haversineDistance(30.3165, 78.0322, 30.3165, 78.0322)
    expect(sameSpot).toBe(0)

    // ~25m offset
    const nearDist = haversineDistance(30.3165, 78.0322, 30.3167, 78.0323)
    expect(nearDist).toBeGreaterThan(10)
    expect(nearDist).toBeLessThan(60)

    // ~1.5km outside
    const farDist = haversineDistance(30.3165, 78.0322, 30.3300, 78.0322)
    expect(farDist).toBeGreaterThan(1000)
  })

  it('2. Session creation validation & unauthorized creation enforcement', async () => {
    const [subsRes, roomsRes] = await Promise.all([
      fetch(`${BASE}/api/attendance/sessions`, { headers: { Authorization: `Bearer ${facultyAnanyaToken}` } }), // auth check
      fetch(`${BASE}/api/v1/subjects`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    ])
    expect(subsRes.status).toBe(200)
    const subs = (await j(roomsRes)).data
    const rList = (await j(await fetch(`${BASE}/api/v1/classrooms`, { headers: { Authorization: `Bearer ${adminToken}` } }))).data

    subOs = subs.find((s: any) => s.code === 'CS-303') // Assigned to Prof. Ananya Sen
    subDsa = subs.find((s: any) => s.code === 'CS-302') // Assigned to Dr. Vikramaditya Joshi
    roomA204 = rList.find((r: any) => r.roomNumber === 'A-204')
    roomLab101 = rList.find((r: any) => r.roomNumber === 'LAB-101')

    const now = Date.now()

    // Student cannot create session -> 403
    const stuCreate = await fetch(`${BASE}/api/attendance/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        subjectId: subOs._id,
        classroomId: roomLab101._id,
        section: 'CS-3A',
      }),
    })
    expect(stuCreate.status).toBe(403)

    // Faculty Ananya cannot create session for Vikram's subject (CS-302) -> 403
    const unassignedCreate = await fetch(`${BASE}/api/attendance/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({
        subjectId: subDsa._id,
        classroomId: roomLab101._id,
        section: 'CS-3A',
      }),
    })
    expect(unassignedCreate.status).toBe(403)

    // Faculty Ananya creates valid session for CS-303 in LAB-101
    const validCreate = await fetch(`${BASE}/api/attendance/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({
        subjectId: subOs._id,
        classroomId: roomLab101._id,
        section: 'CS-3A',
        startTime: new Date(now - 60000).toISOString(),
        endTime: new Date(now + 30 * 60000).toISOString(),
        lateWindowEnd: new Date(now + 45 * 60000).toISOString(),
        geofenceRadius: 40,
        qrRotationInterval: 30,
        maxGpsAccuracyMeters: 100,
      }),
    })
    const createdData = await j(validCreate)
    expect(validCreate.status).toBe(201)
    expect(createdData.data.status).toBe('scheduled')
    liveSessionId = createdData.data._id || createdData.data.id

    // Start, Pause, Resume lifecycle
    const startRes = await fetch(`${BASE}/api/attendance/sessions/${liveSessionId}/start`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })
    expect(startRes.status).toBe(200)
    expect((await j(startRes)).data.status).toBe('active')

    const pauseRes = await fetch(`${BASE}/api/attendance/sessions/${liveSessionId}/pause`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })
    expect(pauseRes.status).toBe(200)
    expect((await j(pauseRes)).data.status).toBe('paused')

    const resumeRes = await fetch(`${BASE}/api/attendance/sessions/${liveSessionId}/resume`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })
    expect(resumeRes.status).toBe(200)
    expect((await j(resumeRes)).data.status).toBe('active')
  })

  it('3. Dynamic QR generation, student RBAC block, invalid/expired/replay protections', async () => {
    // Student cannot fetch faculty QR secret endpoint -> 403
    const stuQr = await fetch(`${BASE}/api/attendance/sessions/${liveSessionId}/qr`, {
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    })
    expect(stuQr.status).toBe(403)

    // Faculty gets first QR token
    const qrRes1 = await fetch(`${BASE}/api/attendance/sessions/${liveSessionId}/qr`, {
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })
    const qr1 = (await j(qrRes1)).data
    expect(qrRes1.status).toBe(200)
    expect(qr1.token).toBeDefined()

    // Rotate again -> token changes and old token becomes invalidated
    const qrRes2 = await fetch(`${BASE}/api/attendance/sessions/${liveSessionId}/qr`, {
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })
    const qr2 = (await j(qrRes2)).data
    expect(qr2.token).not.toBe(qr1.token)
    activeQrToken = qr2.token

    // Invalid QR rejected -> 400
    const badQr = await fetch(`${BASE}/api/attendance/verify-qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ sessionId: liveSessionId, qrToken: 'totally-fake-token' }),
    })
    expect(badQr.status).toBe(400)

    // Invalidated old token qr1 rejected -> 400
    const oldQr = await fetch(`${BASE}/api/attendance/verify-qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ sessionId: liveSessionId, qrToken: qr1.token }),
    })
    expect(oldQr.status).toBe(400)

    // Expired token simulation rejected -> 400
    const expTokenObj = attendanceEngine.memStore.qrTokens.find((t) => t.tokenHash === sha256(qr2.token))
    if (expTokenObj) {
      const savedExp = expTokenObj.expiresAt
      expTokenObj.expiresAt = new Date(Date.now() - 5000)
      const expRes = await fetch(`${BASE}/api/attendance/verify-qr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
        body: JSON.stringify({ sessionId: liveSessionId, qrToken: activeQrToken }),
      })
      expect(expRes.status).toBe(400)
      expTokenObj.expiresAt = savedExp // restore valid expiry
    }

    // Unenrolled student rejected -> 403
    if (studentRohanToken) {
      const unenrRes = await fetch(`${BASE}/api/attendance/verify-qr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentRohanToken}` },
        body: JSON.stringify({ sessionId: liveSessionId, qrToken: activeQrToken }),
      })
      expect(unenrRes.status).toBe(403)
    }
  })

  it('4. Geofence GPS validation (inside, outside, poor accuracy, stale timestamp, anti-tamper distance)', async () => {
    // Classroom LAB-101 is at DBUU Naugaon (30.3858, 77.9408), max radius 40m
    // A) Outside geofence (~550m away) -> 403 even if frontend claims distance=5
    const outsideRes = await fetch(`${BASE}/api/attendance/verify-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        sessionId: liveSessionId,
        latitude: 30.3910,
        longitude: 77.9408,
        accuracy: 15,
        locationTimestamp: Date.now(),
        distanceMeters: 5, // must be ignored by server!
      }),
    })
    const outsideData = await j(outsideRes)
    expect(outsideRes.status).toBe(403)
    expect(outsideData.code).toBe('OUTSIDE_GEOFENCE')
    expect(outsideData.distanceMeters).toBeGreaterThan(40)

    // B) Excessively poor GPS accuracy (> 100m threshold) -> 400
    const poorAccRes = await fetch(`${BASE}/api/attendance/verify-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        sessionId: liveSessionId,
        latitude: 30.3858,
        longitude: 77.9408,
        accuracy: 250,
        locationTimestamp: Date.now(),
      }),
    })
    expect(poorAccRes.status).toBe(400)
    expect((await j(poorAccRes)).code).toBe('POOR_GPS_ACCURACY')

    // C) Stale location timestamp (10 minutes old) -> 400
    const staleRes = await fetch(`${BASE}/api/attendance/verify-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        sessionId: liveSessionId,
        latitude: 30.3858,
        longitude: 77.9408,
        accuracy: 15,
        locationTimestamp: Date.now() - 10 * 60000,
      }),
    })
    expect(staleRes.status).toBe(400)
    expect((await j(staleRes)).code).toBe('STALE_LOCATION')

    // D) Inside geofence (~15m away, fresh, good accuracy) -> 200
    const insideRes = await fetch(`${BASE}/api/attendance/verify-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        sessionId: liveSessionId,
        latitude: 30.3859,
        longitude: 77.9409,
        accuracy: 12,
        locationTimestamp: Date.now(),
      }),
    })
    const insideData = await j(insideRes)
    expect(insideRes.status).toBe(200)
    expect(insideData.data.insideGeofence).toBe(true)
    expect(insideData.data.distanceMeters).toBeLessThanOrEqual(40)
  })

  it('5. Socket.IO authentication, room authorization, and live attendance + simultaneous duplicate prevention', async () => {
    // 1. Unauthenticated socket rejected
    await expect(
      new Promise<void>((resolve, reject) => {
        const badSock: Socket = ioClient(BASE, { transports: ['websocket'], reconnection: false })
        badSock.on('connect', () => {
          badSock.disconnect()
          reject(new Error('Should not connect without token'))
        })
        badSock.on('connect_error', () => {
          badSock.disconnect()
          resolve()
        })
      })
    ).resolves.toBeUndefined()

    // 2. Unenrolled student blocked from joining CS-3A live session room
    if (studentRohanToken) {
      const unenrSock = ioClient(BASE, {
        auth: { token: studentRohanToken },
        transports: ['websocket'],
        reconnection: false,
      })
      await new Promise<void>((resolve) => {
        unenrSock.on('connect', () => {
          unenrSock.emit('join-session', liveSessionId, (ack: any) => {
            expect(ack.ok).toBe(false)
            unenrSock.disconnect()
            resolve()
          })
        })
      })
    }

    // 3. Wrong faculty (Vikram) blocked from joining Ananya's session staff room
    const vikramSock = ioClient(BASE, {
      auth: { token: facultyVikramToken },
      transports: ['websocket'],
      reconnection: false,
    })
    await new Promise<void>((resolve) => {
      vikramSock.on('connect', () => {
        vikramSock.emit('join-session', liveSessionId, (ack: any) => {
          expect(ack.ok).toBe(false)
          vikramSock.disconnect()
          resolve()
        })
      })
    })

    // 4. Owning faculty Ananya joins live room & receives real-time attendance:marked event
    const facSock = ioClient(BASE, {
      auth: { token: facultyAnanyaToken },
      transports: ['websocket'],
      reconnection: false,
    })

    const liveEventPromise = new Promise<any>((resolve) => {
      facSock.on('attendance:marked', (payload) => {
        resolve(payload)
      })
    })

    await new Promise<void>((resolve) => {
      facSock.on('connect', () => {
        facSock.emit('join-session', liveSessionId, (ack: any) => {
          expect(ack.ok).toBe(true)
          expect(ack.scope).toBe('staff')
          resolve()
        })
      })
    })

    // Verify QR for Abhinav -> test replay blocked on second /verify-qr
    const vQr1 = await fetch(`${BASE}/api/attendance/verify-qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ sessionId: liveSessionId, qrToken: activeQrToken }),
    })
    const vQr1Data = await j(vQr1)
    expect(vQr1.status).toBe(200)
    const qrPassToken = vQr1Data.data.qrPassToken

    // Replay attempt of same raw QR token by same student -> 409 Conflict
    const replayQr = await fetch(`${BASE}/api/attendance/verify-qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ sessionId: liveSessionId, qrToken: activeQrToken }),
    })
    expect(replayQr.status).toBe(409)

    // Simultaneous duplicate mark submissions (race condition test)
    const submitBody = JSON.stringify({
      sessionId: liveSessionId,
      qrPassToken,
      latitude: 30.3859,
      longitude: 77.9409,
      accuracy: 10,
      locationTimestamp: Date.now(),
    })

    const [sim1, sim2] = await Promise.all([
      fetch(`${BASE}/api/attendance/mark`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
        body: submitBody,
      }),
      fetch(`${BASE}/api/attendance/mark`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
        body: submitBody,
      }),
    ])
    const statuses = [sim1.status, sim2.status].sort()
    expect(statuses).toEqual([201, 409]) // Exactly 1 succeeds, 1 blocked!

    // Wait for live Socket.IO event on faculty monitor & verify no raw coordinates leaked
    const pushed = await liveEventPromise
    expect(pushed.sessionId).toBe(liveSessionId)
    expect(pushed.record.status).toBe('present')
    expect(pushed.record.location).toBeUndefined()
    facSock.disconnect()
  })

  it('6. Manual marking, correction audit logs, late attendance, session expiry & RBAC', async () => {
    // Faculty marks/corrects Priya manually -> requires reason
    const priyaUser = (await j(await fetch(`${BASE}/api/v1/users?search=DBUU-STU-502`, { headers: { Authorization: `Bearer ${adminToken}` } }))).users[0]
    const priyaId = priyaUser._id || priyaUser.id

    // No reason rejected
    const noReasonRes = await fetch(`${BASE}/api/attendance/manual-mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({ sessionId: liveSessionId, studentId: priyaId, status: 'excused', reason: '' }),
    })
    expect(noReasonRes.status).toBe(400)

    // Valid manual mark -> 201
    const manualRes = await fetch(`${BASE}/api/attendance/manual-mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({
        sessionId: liveSessionId,
        studentId: priyaId,
        status: 'excused',
        reason: 'Approved university hackathon duty',
      }),
    })
    expect(manualRes.status).toBe(201)
    const manualRecord = (await j(manualRes)).data

    // Manual status correction with audit log -> 200
    const corrRes = await fetch(`${BASE}/api/attendance/records/${manualRecord._id || manualRecord.id}/correction`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({
        newStatus: 'present',
        reason: 'Student arrived right after hackathon briefing',
      }),
    })
    const corrData = await j(corrRes)
    expect(corrRes.status).toBe(200)
    expect(corrData.data.status).toBe('present')
    expect(corrData.data.correctionHistory.length).toBeGreaterThanOrEqual(2)

    // End session -> invalidates QR & completes
    const endRes = await fetch(`${BASE}/api/attendance/sessions/${liveSessionId}/end`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })
    expect(endRes.status).toBe(200)
    expect((await j(endRes)).data.status).toBe('completed')

    // Submission to ended session blocked -> 400
    const postEndMark = await fetch(`${BASE}/api/attendance/mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        sessionId: liveSessionId,
        qrToken: activeQrToken,
        latitude: 30.3859,
        longitude: 77.9409,
        accuracy: 10,
        locationTimestamp: Date.now(),
      }),
    })
    expect(postEndMark.status).toBe(400)

    // Create Late-window session & verify submission in (endTime, lateWindowEnd] is recorded as 'late'
    const now = Date.now()
    const lateSessRes = await fetch(`${BASE}/api/attendance/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({
        subjectId: subOs._id,
        classroomId: roomLab101._id,
        section: 'CS-3A',
        startTime: new Date(now - 30 * 60000).toISOString(),
        endTime: new Date(now - 60000).toISOString(), // already passed!
        lateWindowEnd: new Date(now + 10 * 60000).toISOString(), // still inside late window!
        geofenceEnabled: true,
        qrEnabled: true,
        autoStart: true,
      }),
    })
    expect(lateSessRes.status).toBe(201)
    const lateSess = (await j(lateSessRes)).data
    const lateSessId = lateSess._id || lateSess.id

    const lateQr = (await j(await fetch(`${BASE}/api/attendance/sessions/${lateSessId}/qr`, { headers: { Authorization: `Bearer ${facultyAnanyaToken}` } }))).data
    const lateMarkRes = await fetch(`${BASE}/api/attendance/mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        sessionId: lateSessId,
        qrToken: lateQr.token,
        latitude: 30.3858,
        longitude: 77.9408,
        accuracy: 10,
        locationTimestamp: Date.now(),
      }),
    })
    const lateMarkData = await j(lateMarkRes)
    expect(lateMarkRes.status).toBe(201)
    expect(lateMarkData.data.record.status).toBe('late')

    // End late session too & verify expired window rejection on expired session
    await fetch(`${BASE}/api/attendance/sessions/${lateSessId}/end`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })

    // Expired window session (active flag but time window completely elapsed)
    const expWinRes = await fetch(`${BASE}/api/attendance/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({
        subjectId: subOs._id,
        classroomId: roomLab101._id,
        section: 'CS-3A',
        startTime: new Date(now - 60 * 60000).toISOString(),
        endTime: new Date(now - 20 * 60000).toISOString(),
        lateWindowEnd: new Date(now - 5 * 60000).toISOString(),
        geofenceEnabled: false,
        qrEnabled: false,
        autoStart: true,
      }),
    })
    const expWinSess = (await j(expWinRes)).data
    const expWinMark = await fetch(`${BASE}/api/attendance/mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ sessionId: expWinSess._id || expWinSess.id }),
    })
    expect(expWinMark.status).toBe(400)
    expect((await j(expWinMark)).code).toBe('SESSION_EXPIRED')

    await fetch(`${BASE}/api/attendance/sessions/${expWinSess._id || expWinSess.id}/end`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })

    // Audit Logs & Admin Overview RBAC
    const facAudit = await fetch(`${BASE}/api/attendance/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })
    expect(facAudit.status).toBe(403)

    const admAudit = await fetch(`${BASE}/api/attendance/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    const logsData = await j(admAudit)
    expect(admAudit.status).toBe(200)
    expect(logsData.data.some((l: any) => l.action === 'STATUS_CORRECTION')).toBe(true)
    expect(logsData.data.some((l: any) => l.action === 'QR_REPLAY_FLAGGED')).toBe(true)

    // Student history & summary
    const [myRecRes, mySumRes] = await Promise.all([
      fetch(`${BASE}/api/attendance/my-records`, { headers: { Authorization: `Bearer ${studentAbhinavToken}` } }),
      fetch(`${BASE}/api/attendance/my-summary`, { headers: { Authorization: `Bearer ${studentAbhinavToken}` } }),
    ])
    expect(myRecRes.status).toBe(200)
    expect(mySumRes.status).toBe(200)
    expect((await j(myRecRes)).data.length).toBeGreaterThanOrEqual(2)
    expect((await j(mySumRes)).data.overallPercentage).toBeDefined()
  })

  it('9. Live Face Verification enrollment, matching, mismatch rejection, and mandatory face session mark', async () => {
    const meRes = await fetch(`${BASE}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    })
    const meData = await j(meRes)
    const abhinavId = meData.user?._id || meData.user?.id || 'user-student-1'

    const enrolledDescriptor = Array.from({ length: 64 }, (_, i) => (i % 2 === 0 ? 0.8 : 0.2))
    const mismatchedDescriptor = Array.from({ length: 64 }, (_, i) => (i % 2 === 0 ? 0.1 : 0.9))

    // Enroll student biometric descriptor
    const enrollRes = await fetch(`${BASE}/api/attendance/face-enroll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ descriptor: enrolledDescriptor }),
    })
    expect(enrollRes.status).toBe(201)
    expect((await j(enrollRes)).data.enrolled).toBe(true)

    // 2nd student enrollment attempt MUST be rejected (one-time enrollment only) -> 403
    const reEnrollRes = await fetch(`${BASE}/api/attendance/face-enroll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ descriptor: mismatchedDescriptor }),
    })
    expect(reEnrollRes.status).toBe(403)
    expect((await j(reEnrollRes)).code).toBe('FACE_ALREADY_ENROLLED')

    // Faculty cannot edit/reset student Face ID -> 403
    const facResetRes = await fetch(`${BASE}/api/attendance/admin/faces/${abhinavId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })
    expect(facResetRes.status).toBe(403)

    // Admin CAN update student Face ID -> 200
    const adminUpdateRes = await fetch(`${BASE}/api/attendance/admin/faces/${abhinavId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ descriptor: enrolledDescriptor }),
    })
    expect(adminUpdateRes.status).toBe(200)
    expect((await j(adminUpdateRes)).data.enrolled).toBe(true)

    const statusRes = await fetch(`${BASE}/api/attendance/face-status`, {
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    })
    const statusBody = await j(statusRes)
    expect(statusRes.status).toBe(200)
    expect(statusBody.data.enrolled).toBe(true)
    expect(statusBody.data.lockedForStudent).toBe(true)

    // Create a session requiring Face Verification
    const now = Date.now()
    const faceSessRes = await fetch(`${BASE}/api/attendance/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({
        subjectId: subOs._id,
        classroomId: roomLab101._id,
        section: 'CS-3A',
        startTime: new Date(now - 60000).toISOString(),
        endTime: new Date(now + 40 * 60000).toISOString(),
        lateWindowMinutes: 10,
        geofenceEnabled: false,
        qrEnabled: false,
        faceVerificationEnabled: true,
        autoStart: true,
      }),
    })
    const faceSess = (await j(faceSessRes)).data
    const faceSessId = faceSess._id || faceSess.id
    expect(faceSessRes.status).toBe(201)
    expect(faceSess.faceVerificationEnabled).toBe(true)

    // Attempt mark without facePassToken -> 400 FACE_VERIFICATION_REQUIRED
    const missingFaceMark = await fetch(`${BASE}/api/attendance/mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ sessionId: faceSessId }),
    })
    expect(missingFaceMark.status).toBe(400)
    expect((await j(missingFaceMark)).code).toBe('FACE_VERIFICATION_REQUIRED')

    // Attempt verify with mismatched face -> 403 FACE_MISMATCH
    const mismatchRes = await fetch(`${BASE}/api/attendance/verify-face`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ sessionId: faceSessId, descriptor: mismatchedDescriptor, livenessPassed: true }),
    })
    expect(mismatchRes.status).toBe(403)
    expect((await j(mismatchRes)).code).toBe('FACE_MISMATCH')

    // Verify with matching face -> 200 facePassToken
    const matchRes = await fetch(`${BASE}/api/attendance/verify-face`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ sessionId: faceSessId, descriptor: enrolledDescriptor, livenessPassed: true }),
    })
    const matchData = await j(matchRes)
    expect(matchRes.status).toBe(200)
    expect(matchData.data.verified).toBe(true)
    expect(matchData.data.facePassToken).toBeTruthy()
    expect(matchData.data.confidenceScore).toBeGreaterThanOrEqual(90)

    // Mark attendance with valid facePassToken -> 201 Present with faceVerification metadata
    const markedRes = await fetch(`${BASE}/api/attendance/mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ sessionId: faceSessId, facePassToken: matchData.data.facePassToken }),
    })
    const markedData = await j(markedRes)
    expect(markedRes.status).toBe(201)
    expect(markedData.data.record.faceVerification?.verified).toBe(true)
    expect(markedData.data.record.faceVerification?.confidenceScore).toBeGreaterThanOrEqual(90)

    // Admin resets student Face ID -> allows fresh 1-time enrollment again
    const adminResetRes = await fetch(`${BASE}/api/attendance/admin/faces/${abhinavId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(adminResetRes.status).toBe(200)
    expect((await j(adminResetRes)).data.enrolled).toBe(false)

    const freshEnrollRes = await fetch(`${BASE}/api/attendance/face-enroll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ descriptor: enrolledDescriptor }),
    })
    expect(freshEnrollRes.status).toBe(201)

    await fetch(`${BASE}/api/attendance/sessions/${faceSessId}/end`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    })
  })
})
