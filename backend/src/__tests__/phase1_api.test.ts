import { describe, it, expect, beforeAll } from 'vitest'
import app from '../index'
import http from 'http'

let server: http.Server
const PORT = 4099
const BASE = `http://localhost:${PORT}`

beforeAll(async () => {
  server = app.listen(PORT)
  await new Promise((res) => setTimeout(res, 300))
  return () => {
    server.close()
  }
})

describe('UniS Phase 1 - End-to-End API Suite', () => {
  it('1. Health Check returns ok with configured institution branding', async () => {
    const res = await fetch(`${BASE}/health`)
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.status).toBe('ok')
    expect(typeof data.university).toBe('string')
    expect(data.university.length).toBeGreaterThan(2)
  })

  let adminToken = ''
  let facultyToken = ''
  let studentToken = ''

  it('2. Admin Login returns JWT token and sanitized profile', async () => {
    const res = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin@dbuu.ac.in', password: 'Admin@123' }),
    })
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.token).toBeDefined()
    expect(data.user.role).toBe('admin')
    expect(data.user.passwordHash).toBeUndefined()
    adminToken = data.token
  })

  it('3. Faculty Login with ERP ID works', async () => {
    const res = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'DBUU-FAC-101', password: 'Faculty@123' }),
    })
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.token).toBeDefined()
    expect(data.user.erpId).toBe('DBUU-FAC-101')
    facultyToken = data.token
  })

  it('4. Student Login with Email works', async () => {
    const res = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'student@dbuu.ac.in', password: 'Student@123' }),
    })
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.token).toBeDefined()
    expect(data.user.erpId).toBe('DBUU-STU-501')
    studentToken = data.token
  })

  it('5. Verify Token via /api/v1/auth/me', async () => {
    const res = await fetch(`${BASE}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.user.name).toContain('Rajesh')
  })

  it('6. Policy Check: Public registration prevents admin assignment', async () => {
    const res = await fetch(`${BASE}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Hacker Joe',
        erpId: 'DBUU-HACK-001',
        email: 'hacker@dbuu.ac.in',
        password: 'Password@123',
        role: 'admin',
      }),
    })
    const data = await res.json()
    expect(res.status).toBe(403)
    expect(data.success).toBe(false)
  })

  it('7. Public registration allows student creation', async () => {
    const res = await fetch(`${BASE}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Deepak Bhatt',
        erpId: 'DBUU-STU-999',
        email: 'deepak.bhatt@dbuu.ac.in',
        password: 'Password@123',
        role: 'student',
        department: 'Computer Science & Engineering',
        semester: 3,
      }),
    })
    const data = await res.json()
    expect(res.status).toBe(201)
    expect(data.success).toBe(true)
    expect(data.user.erpId).toBe('DBUU-STU-999')
  })

  let createdUserId = ''

  it('8. User CRUD: Admin creates a new user', async () => {
    const res = await fetch(`${BASE}/api/v1/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'Kavita Verma',
        erpId: 'DBUU-FAC-205',
        email: 'k.verma@dbuu.ac.in',
        role: 'faculty',
        department: 'Information Technology',
      }),
    })
    const data = await res.json()
    expect(res.status).toBe(201)
    expect(data.success).toBe(true)
    expect(data.user.name).toBe('Kavita Verma')
    createdUserId = data.user._id || data.user.id
  })

  it('9. User CRUD: Admin updates user details', async () => {
    const res = await fetch(`${BASE}/api/v1/users/${createdUserId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'Dr. Kavita Verma',
        phone: '+91 98765 99999',
      }),
    })
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.user.name).toBe('Dr. Kavita Verma')
  })

  it('10. User CRUD: Admin toggles user active/inactive status', async () => {
    const res = await fetch(`${BASE}/api/v1/users/${createdUserId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.user.status).toBe('inactive')
  })

  it('11. User CRUD: Admin deletes user', async () => {
    const res = await fetch(`${BASE}/api/v1/users/${createdUserId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
  })

  it('12. Role Guard: Student cannot access Admin stats', async () => {
    const res = await fetch(`${BASE}/api/v1/stats/admin`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
    expect(res.status).toBe(403)
  })

  it('13. Admin can retrieve Admin stats', async () => {
    const res = await fetch(`${BASE}/api/v1/stats/admin`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    const data = await res.json()
    expect(res.status).toBe(200)
    expect(data.stats.totalStudents).toBe(1248)
    expect(data.stats.atRiskStudents).toBe(18)
  })
})
