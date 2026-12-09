import { describe, it, expect, beforeAll } from 'vitest'
import { io as ioClient, Socket } from 'socket.io-client'
import { httpServer } from '../index'
import { seedPhase2Data } from '../services/seedDataPhase2'
import { seedPhase3Data } from '../services/seedDataPhase3'
import { seedPhase5Data } from '../services/seedDataPhase5'
import { notificationService } from '../modules/notifications/notification.service'
import { setNotificationChannelTestHooks } from '../modules/notifications/notificationChannels.service'
import { isTimeInQuietWindow } from '../modules/notifications/preferences.service'

const PORT = 4095
const BASE = `http://localhost:${PORT}`
const j = async (res: Response): Promise<any> => res.json()

let adminToken = ''
let facultyAnanyaToken = ''
let studentAbhinavToken = ''
let studentSnehaToken = ''
let abhinavId = ''
let snehaId = ''
let deptBtId = ''
let subDbmsId = ''
let subBtId = ''
let progCseId = ''
let semCse3Id = ''
let roomA204Id = ''

beforeAll(async () => {
  await seedPhase2Data()
  await seedPhase3Data()
  await seedPhase5Data()

  await new Promise<void>((resolve) => {
    httpServer.listen(PORT, () => resolve())
  })

  const login = async (identifier: string, password: string) => {
    const res = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    })
    return j(res)
  }

  const [adm, fac, abh, sne] = await Promise.all([
    login('admin@dbuu.ac.in', 'Admin@123'),
    login('faculty@dbuu.ac.in', 'Faculty@123'),
    login('student@dbuu.ac.in', 'Student@123'),
    login('sneha.bisht@dbuu.ac.in', 'Student@123'),
  ])

  adminToken = adm.token
  facultyAnanyaToken = fac.token
  studentAbhinavToken = abh.token
  studentSnehaToken = sne.token
  abhinavId = abh.user.id || abh.user._id
  snehaId = sne.user.id || sne.user._id

  const [deptsRes, subsRes, progsRes, semsRes, roomsRes] = await Promise.all([
    fetch(`${BASE}/api/v1/departments`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    fetch(`${BASE}/api/v1/subjects`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    fetch(`${BASE}/api/v1/programs`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    fetch(`${BASE}/api/v1/semesters`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    fetch(`${BASE}/api/v1/classrooms`, { headers: { Authorization: `Bearer ${adminToken}` } }),
  ])

  const depts = (await j(deptsRes)).data
  const subs = (await j(subsRes)).data
  const progs = (await j(progsRes)).data
  const sems = (await j(semsRes)).data
  const rooms = (await j(roomsRes)).data

  deptBtId = depts.find((d: any) => d.code === 'BT')?._id || ''
  subDbmsId = subs.find((s: any) => s.code === 'CS-301')?._id || ''
  subBtId = subs.find((s: any) => s.code === 'BT-301')?._id || ''
  const progCse = progs.find((p: any) => p.code === 'BTECH-CSE')
  progCseId = progCse?._id || ''
  semCse3Id = sems.find((s: any) => s.semesterNumber === 3 && (s.program?._id || s.program) === progCseId)?._id || ''
  roomA204Id = rooms.find((r: any) => r.roomNumber === 'A-204')?._id || ''

  return () => {
    setNotificationChannelTestHooks({ email: null, push: null, sms: null })
    httpServer.close()
  }
})

describe('UniS Phase 5 - Smart Notifications, Real-Time Delivery, Announcements & Multi-Channel Architecture', () => {
  it('1. Notification creation, duplicate prevention, mark-as-read, archive, delete & unread counts', async () => {
    // Direct create with dedupeKey
    const first = await notificationService.createAndDispatch({
      recipientId: abhinavId,
      title: 'Test Deduplicated Reminder',
      message: 'Initial reminder message.',
      category: 'academic_reminder',
      priority: 'normal',
      actionUrl: '/student/analytics',
      dedupeKey: 'test:dedupe:p5:1',
    })
    expect(first.skippedDuplicate).toBe(false)
    expect(first.notification).toBeDefined()

    // Duplicate key blocked cleanly
    const dup = await notificationService.createAndDispatch({
      recipientId: abhinavId,
      title: 'Test Deduplicated Reminder',
      message: 'Should be suppressed.',
      category: 'academic_reminder',
      dedupeKey: 'test:dedupe:p5:1',
    })
    expect(dup.skippedDuplicate).toBe(true)

    const notifId = first.notification._id || first.notification.id

    // Unread count reflects unread item
    const unreadRes = await fetch(`${BASE}/api/notifications/unread-count`, {
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    })
    expect(unreadRes.status).toBe(200)
    expect((await j(unreadRes)).data.unreadCount).toBeGreaterThanOrEqual(1)

    // Recipient isolation: Sneha CANNOT read or mark Abhinav's notification -> 403
    const snehaReadRes = await fetch(`${BASE}/api/notifications/${notifId}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${studentSnehaToken}` },
    })
    expect(snehaReadRes.status).toBe(403)

    // Abhinav marks read -> 200
    const markRes = await fetch(`${BASE}/api/notifications/${notifId}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    })
    expect(markRes.status).toBe(200)
    expect((await j(markRes)).data.notification.readAt).toBeTruthy()

    // Search & category filter works
    const searchRes = await fetch(`${BASE}/api/notifications?search=Deduplicated&category=academic_reminder`, {
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    })
    expect(searchRes.status).toBe(200)
    expect((await j(searchRes)).data.length).toBe(1)

    // Archive & Delete work
    const archRes = await fetch(`${BASE}/api/notifications/${notifId}/archive`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    })
    expect(archRes.status).toBe(200)

    const delRes = await fetch(`${BASE}/api/notifications/${notifId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    })
    expect(delRes.status).toBe(200)
  })

  it('2. Real-time Socket.IO delivery pushes instant notification & live unreadCount to private user room only', async () => {
    const abhSock: Socket = ioClient(BASE, {
      auth: { token: studentAbhinavToken },
      transports: ['websocket'],
      reconnection: false,
    })
    const sneSock: Socket = ioClient(BASE, {
      auth: { token: studentSnehaToken },
      transports: ['websocket'],
      reconnection: false,
    })

    await Promise.all([
      new Promise<void>((res) => abhSock.on('connect', () => res())),
      new Promise<void>((res) => sneSock.on('connect', () => res())),
    ])

    let snehaLeaked = false
    sneSock.on('notification:new', (p) => {
      if (p.notification?.title === 'Live Socket Ping P5') snehaLeaked = true
    })

    const receivedPromise = new Promise<any>((resolve) => {
      abhSock.on('notification:new', (payload) => {
        if (payload.notification?.title === 'Live Socket Ping P5') resolve(payload)
      })
    })

    await notificationService.createAndDispatch({
      recipientId: abhinavId,
      title: 'Live Socket Ping P5',
      message: 'Real-time Socket.IO verification alert.',
      category: 'admin_update',
      priority: 'high',
    })

    const livePayload = await receivedPromise
    expect(livePayload.notification.title).toBe('Live Socket Ping P5')
    expect(livePayload.unreadCount).toBeGreaterThanOrEqual(1)
    expect(snehaLeaked).toBe(false)

    abhSock.disconnect()
    sneSock.disconnect()
  })

  it('3. Announcements support enrollment visibility scoping, faculty boundaries, read acknowledgements & XSS sanitization', async () => {
    // Student cannot publish announcement -> 403
    const stuPub = await fetch(`${BASE}/api/announcements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ title: 'Unauthorized', content: 'Test', targetType: 'university' }),
    })
    expect(stuPub.status).toBe(403)

    // Faculty cannot publish university-wide or unrelated subject -> 403
    const facUni = await fetch(`${BASE}/api/announcements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({ title: 'Fac Uni', content: 'Test', targetType: 'university', confirmUniversityWide: true }),
    })
    expect(facUni.status).toBe(403)

    const facWrongSub = await fetch(`${BASE}/api/announcements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({ title: 'Wrong Sub', content: 'Test', targetType: 'subject', targetIds: [subBtId] }),
    })
    expect(facWrongSub.status).toBe(403)

    // Admin requires confirmation for university-wide broadcast -> 400 without confirmUniversityWide
    const unconfirmedUni = await fetch(`${BASE}/api/admin/notifications/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'All Campus Notice',
        message: 'Check confirm gate',
        category: 'university_announcement',
        targetType: 'university',
      }),
    })
    expect(unconfirmedUni.status).toBe(400)

    // Admin publishes BT-targeted announcement with XSS script test
    const btAnnRes = await fetch(`${BASE}/api/announcements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'Biotech Lab Inspection',
        content: '<p>BT-301 safety audit scheduled.<script>alert(1)</script></p>',
        targetType: 'department',
        targetIds: [deptBtId],
        priority: 'high',
        pinned: true,
      }),
    })
    expect(btAnnRes.status).toBe(201)
    const btAnn = (await j(btAnnRes)).data
    expect(btAnn.content).not.toContain('<script>')

    // Sneha (Biotech) sees BT announcement; Abhinav (CSE) does NOT
    const [sneAnns, abhAnns] = await Promise.all([
      fetch(`${BASE}/api/announcements`, { headers: { Authorization: `Bearer ${studentSnehaToken}` } }).then(j),
      fetch(`${BASE}/api/announcements`, { headers: { Authorization: `Bearer ${studentAbhinavToken}` } }).then(j),
    ])
    const btAnnId = btAnn._id || btAnn.id
    expect(sneAnns.data.some((a: any) => (a._id || a.id) === btAnnId)).toBe(true)
    expect(abhAnns.data.some((a: any) => (a._id || a.id) === btAnnId)).toBe(false)

    // Sneha acknowledges read
    const ackRes = await fetch(`${BASE}/api/announcements/${btAnnId}/acknowledge`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentSnehaToken}` },
    })
    expect(ackRes.status).toBe(200)
    expect((await j(ackRes)).data.acknowledgementCount).toBe(1)

    // Faculty Ananya notifies own CS-301 students -> 201
    const facOk = await fetch(`${BASE}/api/faculty/notifications/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({
        title: 'DBMS Normalization Quiz Tomorrow',
        message: 'Bring student IDs to A-204.',
        targetType: 'subject',
        targetIds: [subDbmsId],
      }),
    })
    expect(facOk.status).toBe(201)
    expect((await j(facOk)).data.dispatchedCount).toBeGreaterThanOrEqual(1)
  })

  it('4. Scheduled notifications edit, cancel, and automated due dispatch work accurately', async () => {
    const pastIso = new Date(Date.now() - 60000).toISOString()
    const sched1 = await fetch(`${BASE}/api/admin/notifications/schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'Scheduled Academic Reminder P5',
        message: 'Mid-term registration deadline approaching.',
        category: 'academic_reminder',
        targetType: 'role',
        targetIds: ['student'],
        scheduledFor: pastIso,
      }),
    })
    expect(sched1.status).toBe(201)
    const job = (await j(sched1)).data

    // Update scheduled title before dispatch
    const editRes = await fetch(`${BASE}/api/admin/notifications/scheduled/${job.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ title: 'Updated Scheduled Reminder P5' }),
    })
    expect(editRes.status).toBe(200)
    expect((await j(editRes)).data.title).toBe('Updated Scheduled Reminder P5')

    // Process due scheduled jobs -> dispatches notifications!
    const procRes = await fetch(`${BASE}/api/admin/notifications/process-scheduled`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(procRes.status).toBe(200)
    expect((await j(procRes)).data.processedJobs).toBeGreaterThanOrEqual(1)

    // Schedule another future job and cancel it
    const futIso = new Date(Date.now() + 86400000).toISOString()
    const sched2 = await fetch(`${BASE}/api/admin/notifications/schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'Cancellable Notice',
        message: 'Will be cancelled.',
        category: 'admin_update',
        targetType: 'university',
        scheduledFor: futIso,
      }),
    })
    const job2 = (await j(sched2)).data
    const cancelRes = await fetch(`${BASE}/api/admin/notifications/scheduled/${job2.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(cancelRes.status).toBe(200)
    expect((await j(cancelRes)).data.status).toBe('cancelled')
  })

  it('5. Notification preferences, quiet hours & multi-channel honest failure + retry handling work', async () => {
    // Verify overnight quiet hours logic
    expect(isTimeInQuietWindow('22:00', '07:00', new Date('2026-11-27T23:30:00'))).toBe(true)
    expect(isTimeInQuietWindow('22:00', '07:00', new Date('2026-11-27T14:00:00'))).toBe(false)

    // Abhinav disables announcements in preferences -> optional announcements suppressed, mandatory security still delivers
    const updPref = await fetch(`${BASE}/api/notification-preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        categoryPreferences: { announcements: false },
        channelPreferences: { inApp: true, email: true, push: true, sms: true },
      }),
    })
    expect(updPref.status).toBe(200)

    const suppressed = await notificationService.createAndDispatch({
      recipientId: abhinavId,
      title: 'Opted-Out Announcement',
      message: 'Should be skipped.',
      category: 'university_announcement',
    })
    expect((suppressed as any).skippedByPreference).toBe(true)

    const mandatorySec = await notificationService.createAndDispatch({
      recipientId: abhinavId,
      title: 'Mandatory Security Notice P5',
      message: 'Mandatory campus security alert always delivered.',
      category: 'system_security_alert',
      isMandatory: true,
    })
    expect(mandatorySec.notification).toBeTruthy()

    // Multi-channel: unconfigured SMTP, Push, SMS MUST log status='failed' honestly (never fake success!)
    const unconfRes = await notificationService.createAndDispatch({
      recipientId: abhinavId,
      title: 'Multi-Channel Honest Test',
      message: 'Verifying unconfigured external provider failure tracking.',
      category: 'academic_reminder',
      requestedChannels: ['email', 'push', 'sms'],
    })
    const emailDel = unconfRes.deliveries.find((d) => d.channel === 'email')
    const pushDel = unconfRes.deliveries.find((d) => d.channel === 'push')
    const smsDel = unconfRes.deliveries.find((d) => d.channel === 'sms')
    expect(emailDel?.status).toBe('failed')
    expect(emailDel?.errorMessage).toContain('not configured')
    expect(pushDel?.status).toBe('failed')
    expect(smsDel?.status).toBe('failed')

    // Multi-channel transient failure -> retry succeeds on attempt 2!
    let callCount = 0
    setNotificationChannelTestHooks({
      email: async () => {
        callCount += 1
        if (callCount === 1) throw new Error('ETIMEDOUT temporary SMTP drop')
        return { providerReference: 'smtp-recovered-ok' }
      },
      push: async () => {
        throw new Error('410 Gone push endpoint expired')
      },
    })

    const retryOut = await notificationService.createAndDispatch({
      recipientId: abhinavId,
      title: 'Retry Channel Verification',
      message: 'Testing email retry & push permanent failure.',
      category: 'academic_reminder',
      requestedChannels: ['email', 'push'],
    })
    const emailRetry = retryOut.deliveries.find((d) => d.channel === 'email')
    const pushFail = retryOut.deliveries.find((d) => d.channel === 'push')
    expect(emailRetry?.status).toBe('delivered')
    expect(emailRetry?.attempts).toBe(2)
    expect(pushFail?.status).toBe('failed')
    setNotificationChannelTestHooks({ email: null, push: null, sms: null })

    // Re-enable announcements for subsequent tests
    await fetch(`${BASE}/api/notification-preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        categoryPreferences: { announcements: true },
        channelPreferences: { inApp: true, email: false, push: false, sms: false },
      }),
    })
  })

  it('6. Attendance Correction Request + Phase 2 Timetable + Phase 4 AI Smart Reminders + Admin Notification Analytics', async () => {
    // 1. Find a past completed session for Abhinav and submit Correction Request
    const sessList = (await j(await fetch(`${BASE}/api/attendance/sessions`, { headers: { Authorization: `Bearer ${facultyAnanyaToken}` } }))).data
    const ananyaPastSess = sessList.find((s: any) => s.status === 'completed' && s.sessionCode === 'ATT-SEED-HIST-09')
    expect(ananyaPastSess).toBeDefined()

    const creqRes = await fetch(`${BASE}/api/attendance/correction-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        sessionId: ananyaPastSess._id || ananyaPastSess.id,
        requestedStatus: 'excused',
        reason: 'Represented DBUU at inter-college robotics hackathon',
      }),
    })
    expect(creqRes.status).toBe(201)
    const creq = (await j(creqRes)).data

    // Faculty Ananya received notification for correction request
    const facNotifs = (await j(await fetch(`${BASE}/api/notifications?category=correction_requested`, {
      headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
    }))).data
    expect(facNotifs.some((n: any) => n.message.includes('Abhinav'))).toBe(true)

    // Sneha cannot resolve request -> 403
    const badResolve = await fetch(`${BASE}/api/attendance/correction-requests/${creq.id}/resolve`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentSnehaToken}` },
      body: JSON.stringify({ decision: 'approved' }),
    })
    expect(badResolve.status).toBe(403)

    // Faculty Ananya approves correction request -> student notified with approval message
    const okResolve = await fetch(`${BASE}/api/attendance/correction-requests/${creq.id}/resolve`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({ decision: 'approved', resolutionNote: 'Verified duty certificate' }),
    })
    expect(okResolve.status).toBe(200)

    const abhCorrNotifs = (await j(await fetch(`${BASE}/api/notifications?category=correction_resolved`, {
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    }))).data
    expect(abhCorrNotifs.some((n: any) => n.title.includes('Approved'))).toBe(true)

    // 2. Phase 2 Timetable mutation triggers real notification to faculty & students
    const ttAdd = await fetch(`${BASE}/api/v1/timetable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        academicYear: (await j(await fetch(`${BASE}/api/v1/academic-years`, { headers: { Authorization: `Bearer ${adminToken}` } }))).data.find((y: any) => y.isActive)._id,
        program: progCseId,
        semester: semCse3Id,
        section: 'CS-3A',
        subject: subDbmsId,
        faculty: (await j(await fetch(`${BASE}/api/v1/faculty`, { headers: { Authorization: `Bearer ${adminToken}` } }))).data.find((f: any) => f.erpId === 'DBUU-FAC-101')._id,
        classroom: roomA204Id,
        weekday: 'Saturday',
        startTime: '10:00',
        endTime: '11:00',
      }),
    })
    expect(ttAdd.status).toBe(201)
    const abhTtNotifs = (await j(await fetch(`${BASE}/api/notifications?category=timetable_changed`, {
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    }))).data
    expect(abhTtNotifs.length).toBeGreaterThanOrEqual(1)

    // 3. AI Smart Reminders deduplication check
    const sr1 = await fetch(`${BASE}/api/admin/notifications/run-smart-reminders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(sr1.status).toBe(200)
    const sr2 = await fetch(`${BASE}/api/admin/notifications/run-smart-reminders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect((await j(sr2)).data.skippedDuplicates).toBeGreaterThanOrEqual(1)

    // 4. Admin Notification Analytics & AI Smart Suggestions (student forbidden 403, admin receives real KPIs + suggestions)
    const stuAna = await fetch(`${BASE}/api/admin/notifications/analytics`, {
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    })
    expect(stuAna.status).toBe(403)

    const [admAna, sugRes] = await Promise.all([
      fetch(`${BASE}/api/admin/notifications/analytics`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/admin/notifications/smart-suggestions`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    ])
    expect(admAna.status).toBe(200)
    expect(sugRes.status).toBe(200)
    const anaData = (await j(admAna)).data
    const sugData = (await j(sugRes)).data
    expect(anaData.kpis.totalNotificationsSent).toBeGreaterThanOrEqual(5)
    expect(anaData.kpis.failedDeliveryCount).toBeGreaterThanOrEqual(1)
    expect(anaData.categoryBreakdown.length).toBeGreaterThanOrEqual(2)
    expect(anaData.weeklyTrends.length).toBeGreaterThanOrEqual(1)
    expect(sugData.suggestedTimingNote).toBeDefined()
    expect(Array.isArray(sugData.suggestions)).toBe(true)
  })
})
