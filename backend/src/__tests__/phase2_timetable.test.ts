import { describe, it, expect, beforeAll } from 'vitest'
import http from 'http'
import app from '../index'
import { seedPhase2Data } from '../services/seedDataPhase2'

let server: http.Server
const PORT = 4098
const BASE = `http://localhost:${PORT}`

let adminToken = ''
let facultyToken = ''
let studentToken = ''

const j = async (res: Response): Promise<any> => res.json()

beforeAll(async () => {
  await seedPhase2Data()
  server = app.listen(PORT)
  await new Promise((res) => setTimeout(res, 250))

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
  facultyToken = await login('faculty@dbuu.ac.in', 'Faculty@123')
  studentToken = await login('student@dbuu.ac.in', 'Student@123')

  return () => {
    server.close()
  }
})

describe('UniS Phase 2 - Academic, Classroom, Enrollment & Timetable Conflict Suite', () => {
  it('1. University Overview returns seeded counts & active academic year', async () => {
    const res = await fetch(`${BASE}/api/v1/university/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    const data = await j(res)
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.data.totalDepartments).toBeGreaterThanOrEqual(4)
    expect(data.data.totalPrograms).toBeGreaterThanOrEqual(2)
    expect(data.data.totalClassrooms).toBeGreaterThanOrEqual(4)
    expect(data.data.activeAcademicYear?.name).toBe('2026-27')
  })

  it('2. Department delete prevents deletion when dependencies exist, allows empty department deletion', async () => {
    // Seeded CSE department has programs & subjects -> should fail with 409
    const listRes = await fetch(`${BASE}/api/v1/departments`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    const listData = await j(listRes)
    const cse = listData.data.find((d: any) => d.code === 'CSE')
    expect(cse).toBeDefined()

    const failDel = await fetch(`${BASE}/api/v1/departments/${cse._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(failDel.status).toBe(409)

    // Create temporary department and delete cleanly
    const createRes = await fetch(`${BASE}/api/v1/departments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ name: 'Aerospace Engineering', code: 'AE-TEMP', description: 'Temp dept' }),
    })
    expect(createRes.status).toBe(201)
    const created = (await j(createRes)).data

    const okDel = await fetch(`${BASE}/api/v1/departments/${created._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(okDel.status).toBe(200)
  })

  it('3. Semester validation prevents overlapping academic periods within same program', async () => {
    // BTECH-CSE has Sem 3 from 2026-08-01 to 2026-12-20 in ay-2026
    const yearsRes = await fetch(`${BASE}/api/v1/academic-years`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    const years = (await j(yearsRes)).data
    const activeAy = years.find((y: any) => y.name === '2026-27')

    const progsRes = await fetch(`${BASE}/api/v1/programs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    const progs = (await j(progsRes)).data
    const cseProg = progs.find((p: any) => p.code === 'BTECH-CSE')

    const overlapRes = await fetch(`${BASE}/api/v1/semesters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'Overlapping Sem 5',
        semesterNumber: 5,
        academicYear: activeAy._id,
        program: cseProg._id,
        startDate: '2026-10-01',
        endDate: '2026-12-30',
        status: 'upcoming',
      }),
    })
    expect(overlapRes.status).toBe(409)
  })

  it('4. Enrollment section transfer rejects same-section transfer and logs valid transfer', async () => {
    const enrollRes = await fetch(`${BASE}/api/v1/enrollments`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    const enrollments = (await j(enrollRes)).data
    const priyaEnrollment = enrollments.find((e: any) => e.student?.erpId === 'DBUU-STU-502')
    expect(priyaEnrollment).toBeDefined()

    // Same section rejected
    const sameRes = await fetch(`${BASE}/api/v1/enrollments/${priyaEnrollment._id}/transfer`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ newSection: priyaEnrollment.section, reason: 'No change' }),
    })
    expect(sameRes.status).toBe(400)

    // Valid transfer CS-3A -> CS-3B
    const validRes = await fetch(`${BASE}/api/v1/enrollments/${priyaEnrollment._id}/transfer`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ newSection: 'CS-3B', reason: 'Batch balancing' }),
    })
    const validData = await j(validRes)
    expect(validRes.status).toBe(200)
    expect(validData.data.section).toBe('CS-3B')
    expect(validData.data.transferHistory.length).toBeGreaterThanOrEqual(1)
  })

  it('5. Timetable conflict detection enforces classroom, faculty, section overlaps & allows adjacent times', async () => {
    const [yearsRes, progsRes, semsRes, subsRes, roomsRes, facRes] = await Promise.all([
      fetch(`${BASE}/api/v1/academic-years`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/v1/programs`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/v1/semesters`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/v1/subjects`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/v1/classrooms`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/v1/faculty`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    ])

    const years = (await j(yearsRes)).data
    const progs = (await j(progsRes)).data
    const sems = (await j(semsRes)).data
    const subs = (await j(subsRes)).data
    const rooms = (await j(roomsRes)).data
    const facs = (await j(facRes)).data

    const ayActive = years.find((y: any) => y.name === '2026-27')
    const ayCompleted = years.find((y: any) => y.status === 'completed')
    const progCse = progs.find((p: any) => p.code === 'BTECH-CSE')
    const sem3 = sems.find((s: any) => s.semesterNumber === 3 && (s.program?._id || s.program) === progCse._id)
    const subDbms = subs.find((s: any) => s.code === 'CS-301')
    const subOs = subs.find((s: any) => s.code === 'CS-303')
    const roomA204 = rooms.find((r: any) => r.roomNumber === 'A-204')
    const roomA205 = rooms.find((r: any) => r.roomNumber === 'A-205')
    const facAnanya = facs.find((f: any) => f.erpId === 'DBUU-FAC-101')
    const facVikram = facs.find((f: any) => f.erpId === 'DBUU-FAC-102')

    // A) Base valid entry on Saturday 14:00-15:00
    const baseRes = await fetch(`${BASE}/api/v1/timetable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        academicYear: ayActive._id,
        program: progCse._id,
        semester: sem3._id,
        section: 'CS-3A',
        subject: subDbms._id,
        faculty: facAnanya._id,
        classroom: roomA204._id,
        weekday: 'Saturday',
        startTime: '14:00',
        endTime: '15:00',
      }),
    })
    expect(baseRes.status).toBe(201)

    // B) Classroom double-booking: different faculty & different section, SAME room A-204 overlapping 14:30-15:30
    const roomConflictRes = await fetch(`${BASE}/api/v1/timetable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        academicYear: ayActive._id,
        program: progCse._id,
        semester: sem3._id,
        section: 'CS-3B',
        subject: subOs._id,
        faculty: facVikram._id,
        classroom: roomA204._id,
        weekday: 'Saturday',
        startTime: '14:30',
        endTime: '15:30',
      }),
    })
    const roomConflictData = await j(roomConflictRes)
    expect(roomConflictRes.status).toBe(409)
    expect(roomConflictData.conflictType).toBe('classroom')

    // C) Faculty double-booking: SAME faculty Ananya, different room A-205, different section CS-3B, overlapping 14:15-15:15
    const facConflictRes = await fetch(`${BASE}/api/v1/timetable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        academicYear: ayActive._id,
        program: progCse._id,
        semester: sem3._id,
        section: 'CS-3B',
        subject: subOs._id,
        faculty: facAnanya._id,
        classroom: roomA205._id,
        weekday: 'Saturday',
        startTime: '14:15',
        endTime: '15:15',
      }),
    })
    const facConflictData = await j(facConflictRes)
    expect(facConflictRes.status).toBe(409)
    expect(facConflictData.conflictType).toBe('faculty')

    // D) Section overlap: different faculty Vikram, different room A-205, SAME section CS-3A, overlapping 14:00-15:00
    const secConflictRes = await fetch(`${BASE}/api/v1/timetable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        academicYear: ayActive._id,
        program: progCse._id,
        semester: sem3._id,
        section: 'CS-3A',
        subject: subOs._id,
        faculty: facVikram._id,
        classroom: roomA205._id,
        weekday: 'Saturday',
        startTime: '14:00',
        endTime: '15:00',
      }),
    })
    const secConflictData = await j(secConflictRes)
    expect(secConflictRes.status).toBe(409)
    expect(secConflictData.conflictType).toBe('section')

    // E) Adjacent time 15:00-16:00 right after 14:00-15:00 in SAME room, SAME faculty, SAME section MUST NOT conflict
    const adjacentRes = await fetch(`${BASE}/api/v1/timetable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        academicYear: ayActive._id,
        program: progCse._id,
        semester: sem3._id,
        section: 'CS-3A',
        subject: subOs._id,
        faculty: facAnanya._id,
        classroom: roomA204._id,
        weekday: 'Saturday',
        startTime: '15:00',
        endTime: '16:00',
      }),
    })
    expect(adjacentRes.status).toBe(201)

    // F) Completed/closed academic period rejected
    if (ayCompleted) {
      const closedPeriodRes = await fetch(`${BASE}/api/v1/timetable`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          academicYear: ayCompleted._id,
          program: progCse._id,
          semester: sem3._id,
          section: 'CS-3A',
          subject: subOs._id,
          faculty: facAnanya._id,
          classroom: roomA204._id,
          weekday: 'Saturday',
          startTime: '16:00',
          endTime: '17:00',
        }),
      })
      expect(closedPeriodRes.status).toBe(400)
    }
  })

  it('6. RBAC enforces Admin-only mutations & allows Faculty/Student portal reads', async () => {
    // Student cannot create a department
    const stuDept = await fetch(`${BASE}/api/v1/departments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ name: 'Unauthorized Dept', code: 'UNAUTH' }),
    })
    expect(stuDept.status).toBe(403)

    // Faculty cannot create timetable entries directly
    const facTt = await fetch(`${BASE}/api/v1/timetable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyToken}` },
      body: JSON.stringify({ section: 'CS-3A' }),
    })
    expect(facTt.status).toBe(403)

    // Faculty can fetch own subjects & workload & timetable
    const [mySubs, myLoad, myFacTt] = await Promise.all([
      fetch(`${BASE}/api/v1/subjects/my`, { headers: { Authorization: `Bearer ${facultyToken}` } }),
      fetch(`${BASE}/api/v1/faculty/my/workload`, { headers: { Authorization: `Bearer ${facultyToken}` } }),
      fetch(`${BASE}/api/v1/timetable/my`, { headers: { Authorization: `Bearer ${facultyToken}` } }),
    ])
    expect(mySubs.status).toBe(200)
    expect(myLoad.status).toBe(200)
    expect(myFacTt.status).toBe(200)
    expect((await j(mySubs)).data.length).toBeGreaterThanOrEqual(1)

    // Student can fetch own enrollment & timetable
    const [myEnr, myStuTt] = await Promise.all([
      fetch(`${BASE}/api/v1/enrollments/my`, { headers: { Authorization: `Bearer ${studentToken}` } }),
      fetch(`${BASE}/api/v1/timetable/my`, { headers: { Authorization: `Bearer ${studentToken}` } }),
    ])
    expect(myEnr.status).toBe(200)
    expect(myStuTt.status).toBe(200)
    expect((await j(myEnr)).data.length).toBeGreaterThanOrEqual(1)
  })
})
