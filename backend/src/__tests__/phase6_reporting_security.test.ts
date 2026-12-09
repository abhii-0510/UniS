import { describe, it, expect, beforeAll } from 'vitest'
import ExcelJS from 'exceljs'
import { httpServer } from '../index'
import { seedPhase2Data } from '../services/seedDataPhase2'
import { seedPhase3Data } from '../services/seedDataPhase3'
import { seedPhase5Data } from '../services/seedDataPhase5'
import { seedPhase6Data } from '../services/seedDataPhase6'
import { sanitizeAuditValue } from '../modules/audit/audit.service'

const PORT = 4094
const BASE = `http://localhost:${PORT}`
const j = async (res: Response): Promise<any> => res.json()

let adminToken = ''
let facultyToken = ''
let studentToken = ''
let student2Token = ''
let guardianToken = ''
let abhinavId = ''
let priyaId = ''
let cseDeptId = ''
let btDeptId = ''
let yearId2025 = ''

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

  const [adm, fac, stu1, stu2, grd] = await Promise.all([
    login('admin@dbuu.ac.in', 'Admin@123'),
    login('faculty@dbuu.ac.in', 'Faculty@123'),
    login('student@dbuu.ac.in', 'Student@123'),
    login('priya.n@dbuu.ac.in', 'Student@123'),
    login('guardian@dbuu.ac.in', 'Guardian@123'),
  ])

  adminToken = adm.token
  facultyToken = fac.token
  studentToken = stu1.token
  student2Token = stu2.token
  guardianToken = grd.token
  abhinavId = stu1.user.id || stu1.user._id
  priyaId = stu2.user.id || stu2.user._id

  const [dRes, yRes] = await Promise.all([
    fetch(`${BASE}/api/v1/departments`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    fetch(`${BASE}/api/v1/academic-years`, { headers: { Authorization: `Bearer ${adminToken}` } }),
  ])
  const depts = (await j(dRes)).data || []
  const years = (await j(yRes)).data || []
  cseDeptId = depts.find((d: any) => d.code === 'CSE')?._id || ''
  btDeptId = depts.find((d: any) => d.code === 'BT')?._id || ''
  yearId2025 = years.find((y: any) => !y.isActive)?._id || ''

  return () => {
    httpServer.close()
  }
})

describe('UniS Phase 6 - Advanced Reporting, Exports, Guardian Portal, Audit & Production Readiness', () => {
  it('1. Advanced Reporting calculates real verified metrics matching database sessions & supports saved configs', async () => {
    const [repRes, anRes] = await Promise.all([
      fetch(`${BASE}/api/reports/attendance`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/analytics/overview`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    ])
    expect(repRes.status).toBe(200)
    expect(anRes.status).toBe(200)

    const rep = (await j(repRes)).data
    const an = (await j(anRes)).data

    // Totals match underlying analytics engine strictly
    expect(rep.summary.totalStudents).toBe(an.kpis.totalStudentsAnalyzed)
    expect(rep.summary.overallAttendancePercentage).toBe(an.kpis.averageUniversityAttendance)
    expect(rep.classroomUtilization.length).toBeGreaterThanOrEqual(1)
    expect(rep.facultyActivity.length).toBeGreaterThanOrEqual(1)
    expect(rep.comparisons.currentSemesterVsPrevious).toBeDefined()
    expect(rep.comparisons.currentMonthVsPrevious).toBeDefined()

    // Save + list + delete ReportConfiguration
    const createCfgRes = await fetch(`${BASE}/api/reports/configs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'CSE Audit Config',
        reportScope: 'department',
        filters: { departmentId: cseDeptId },
        defaultFormat: 'xlsx',
        isShared: true,
        scheduleFrequency: 'weekly',
      }),
    })
    expect(createCfgRes.status).toBe(201)
    const cfgId = (await j(createCfgRes)).data.id

    const listCfgRes = await fetch(`${BASE}/api/reports/configs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect((await j(listCfgRes)).data.some((c: any) => c.name === 'CSE Audit Config')).toBe(true)

    const delCfg = await fetch(`${BASE}/api/reports/configs/${cfgId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(delCfg.status).toBe(200)
  })

  it('2. Strict RBAC & IDOR protection blocks unauthorized access to reports, student cards & user profiles', async () => {
    // Student cannot inspect another student report card or university/dept reports
    const stuOtherCard = await fetch(`${BASE}/api/reports/student/${priyaId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
    expect(stuOtherCard.status).toBe(403)

    const stuUniv = await fetch(`${BASE}/api/reports/university`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
    expect(stuUniv.status).toBe(403)

    // Horizontal IDOR prevention on /api/v1/users/:id
    const idorUser = await fetch(`${BASE}/api/v1/users/${priyaId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
    expect(idorUser.status).toBe(403)

    // Faculty cannot access unassigned department report or university report
    const facDept = await fetch(`${BASE}/api/reports/department/${btDeptId}`, {
      headers: { Authorization: `Bearer ${facultyToken}` },
    })
    expect(facDept.status).toBe(403)

    const facUniv = await fetch(`${BASE}/api/reports/university`, {
      headers: { Authorization: `Bearer ${facultyToken}` },
    })
    expect(facUniv.status).toBe(403)

    // Student CAN inspect own report card cleanly and never receives fabricated exam scores
    const ownCardRes = await fetch(`${BASE}/api/reports/student/${abhinavId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
    expect(ownCardRes.status).toBe(200)
    const ownCard = (await j(ownCardRes)).data
    expect(ownCard.student.erpId).toBe('DBUU-STU-501')
    expect(ownCard.examinationGradesIncluded).toBe(false)
    expect(ownCard.academicExaminationNotice).toContain('never fabricated')
  })

  it('3. PDF, multi-sheet Excel XLSX, CSV & Printable HTML report exports generate valid files', async () => {
    const expRes = await fetch(`${BASE}/api/reports/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        scope: 'university',
        format: 'pdf',
        filters: {},
      }),
    })
    expect(expRes.status).toBe(201)
    const repCode = (await j(expRes)).data.reportCode
    expect(repCode).toContain('RPT-')

    // PDF verification
    const pdfRes = await fetch(`${BASE}/api/reports/history/${repCode}/download?format=pdf`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(pdfRes.status).toBe(200)
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer())
    expect(pdfBuf.subarray(0, 5).toString('utf8')).toBe('%PDF-')

    // Excel XLSX verification (magic zip header + parse worksheets via ExcelJS)
    const xlsxRes = await fetch(`${BASE}/api/reports/history/${repCode}/download?format=xlsx`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(xlsxRes.status).toBe(200)
    const xlsxBuf = Buffer.from(await xlsxRes.arrayBuffer())
    expect(xlsxBuf.subarray(0, 2).toString('utf8')).toBe('PK')
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(xlsxBuf as any)
    expect(wb.worksheets.length).toBeGreaterThanOrEqual(3)

    // CSV verification
    const csvRes = await fetch(`${BASE}/api/reports/history/${repCode}/download?format=csv`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(csvRes.status).toBe(200)
    const csvText = await csvRes.text()
    expect(csvText).toContain('SUMMARY TOTALS')

    // Printable HTML verification
    const htmlRes = await fetch(`${BASE}/api/reports/history/${repCode}/download?format=html`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(htmlRes.status).toBe(200)
    const htmlText = await htmlRes.text()
    expect(htmlText).toContain('<!DOCTYPE html>')
    expect(htmlText).toContain(repCode)
  })

  it('4. Guardian Portal enforces exact match linking, consent, admin approval, access audit, revocation & module toggle', async () => {
    // Pre-seeded verified guardian can view linked Abhinav attendance + timetable, but NOT unlinked Priya
    const wardListRes = await fetch(`${BASE}/api/guardian/students`, {
      headers: { Authorization: `Bearer ${guardianToken}` },
    })
    expect(wardListRes.status).toBe(200)
    const wards = (await j(wardListRes)).data
    expect(wards.links.some((l: any) => l.studentId === abhinavId && l.isAuthorized)).toBe(true)

    const allowedWard = await fetch(`${BASE}/api/guardian/students/${abhinavId}/attendance`, {
      headers: { Authorization: `Bearer ${guardianToken}` },
    })
    expect(allowedWard.status).toBe(200)

    const forbiddenWard = await fetch(`${BASE}/api/guardian/students/${priyaId}/attendance`, {
      headers: { Authorization: `Bearer ${guardianToken}` },
    })
    expect(forbiddenWard.status).toBe(403)

    // Guardian link request must fail if ERP ID & email do not match exactly (zero student search leakage)
    const badMatch = await fetch(`${BASE}/api/guardian/links/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardianToken}` },
      body: JSON.stringify({
        studentErpId: 'DBUU-STU-502',
        studentEmail: 'wrong@dbuu.ac.in',
      }),
    })
    expect(badMatch.status).toBe(400)

    // Valid exact link request -> student consents -> admin authorizes -> guardian accesses -> admin revokes
    const reqLink = await fetch(`${BASE}/api/guardian/links/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardianToken}` },
      body: JSON.stringify({
        studentErpId: 'DBUU-STU-502',
        studentEmail: 'priya.n@dbuu.ac.in',
        relationship: 'Uncle',
      }),
    })
    expect(reqLink.status).toBe(201)
    const linkId = (await j(reqLink)).data.id

    // Still forbidden before student consent & admin authorization
    const premature = await fetch(`${BASE}/api/guardian/students/${priyaId}/attendance`, {
      headers: { Authorization: `Bearer ${guardianToken}` },
    })
    expect(premature.status).toBe(403)

    // Student Priya grants consent
    const consentRes = await fetch(`${BASE}/api/student/guardian-links/${linkId}/consent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${student2Token}` },
      body: JSON.stringify({ consent: 'granted' }),
    })
    expect(consentRes.status).toBe(200)

    // Admin authorizes link
    const authLinkRes = await fetch(`${BASE}/api/admin/guardians/links/${linkId}/authorize`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: 'Verified ID cards' }),
    })
    expect(authLinkRes.status).toBe(200)
    expect((await j(authLinkRes)).data.status).toBe('active')

    // Now authorized!
    const nowAllowed = await fetch(`${BASE}/api/guardian/students/${priyaId}/attendance`, {
      headers: { Authorization: `Bearer ${guardianToken}` },
    })
    expect(nowAllowed.status).toBe(200)

    // Admin revokes -> immediately blocked!
    const revokeRes = await fetch(`${BASE}/api/admin/guardians/links/${linkId}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: 'End of consent term' }),
    })
    expect(revokeRes.status).toBe(200)

    const revokedRead = await fetch(`${BASE}/api/guardian/students/${priyaId}/attendance`, {
      headers: { Authorization: `Bearer ${guardianToken}` },
    })
    expect(revokedRead.status).toBe(403)

    // Disabling Guardian Portal via System Config blocks guardian endpoints cleanly
    const disableRes = await fetch(`${BASE}/api/admin/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ guardianPortalEnabled: false }),
    })
    expect(disableRes.status).toBe(200)

    const disabledPortalCheck = await fetch(`${BASE}/api/guardian/students`, {
      headers: { Authorization: `Bearer ${guardianToken}` },
    })
    expect(disabledPortalCheck.status).toBe(403)

    // Restore enabled state cleanly
    await fetch(`${BASE}/api/admin/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ guardianPortalEnabled: true }),
    })
  })

  it('5. Centralized Audit Trail captures sensitive operations, redacts secrets & exports CSV cleanly', async () => {
    // Secret sanitization check
    const scrubbed = sanitizeAuditValue({
      passwordHash: '$2a$10$abc',
      apiKey: 'secret-key-val',
      nested: { token: 'jwt-value', safeField: 'hello' },
    })
    expect(scrubbed.passwordHash).toBe('[REDACTED]')
    expect(scrubbed.apiKey).toBe('[REDACTED]')
    expect(scrubbed.nested.token).toBe('[REDACTED]')
    expect(scrubbed.nested.safeField).toBe('hello')

    // Trigger a failed login to confirm LOGIN_FAILED audit capture
    await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'student@dbuu.ac.in', password: 'WrongPassword!' }),
    })

    // Student denied access to system audit logs
    const stuAudit = await fetch(`${BASE}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
    expect(stuAudit.status).toBe(403)

    const auditRes = await fetch(`${BASE}/api/admin/audit-logs?limit=100`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(auditRes.status).toBe(200)
    const auditData = (await j(auditRes)).data
    const actions = (auditData.items || []).map((x: any) => x.action)
    expect(actions).toContain('LOGIN_FAILED')
    expect(actions).toContain('REPORT_GENERATED')
    expect(actions).toContain('GUARDIAN_ACCESS_STUDENT_ATTENDANCE')
    expect(actions).toContain('CONFIG_UPDATED')

    const auditCsvRes = await fetch(`${BASE}/api/admin/audit-logs/export?format=csv`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(auditCsvRes.status).toBe(200)
    expect(await auditCsvRes.text()).toContain('Timestamp,ActorId,ActorName')
  })

  it('6. System Health, Background Jobs, Consistency Checks & Backup/Verify/Confirmed Restore work safely', async () => {
    // Non-admin blocked from system health & backups
    const stuHealth = await fetch(`${BASE}/api/admin/system-health`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
    expect(stuHealth.status).toBe(403)

    const healthRes = await fetch(`${BASE}/api/admin/system-health?snapshot=true`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(healthRes.status).toBe(200)
    const health = (await j(healthRes)).data
    expect(health.metrics.apiRequestsTotal).toBeGreaterThan(0)
    expect(health.jobs.length).toBeGreaterThanOrEqual(7)

    // Run consistency job manually
    const jobRes = await fetch(`${BASE}/api/admin/jobs/data_consistency_check/run`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(jobRes.status).toBe(200)
    expect((await j(jobRes)).data.status).toBe('completed')

    const ccRes = await fetch(`${BASE}/api/admin/backups/consistency-check`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(ccRes.status).toBe(200)
    expect((await j(ccRes)).data.healthy).toBe(true)

    // Create backup -> verify SHA-256 -> require explicit confirmation for restore
    const bkpCreate = await fetch(`${BASE}/api/admin/backups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ scope: 'full', note: 'Vitest pre-restore test snapshot' }),
    })
    expect(bkpCreate.status).toBe(201)
    const bkpData = (await j(bkpCreate)).data
    expect(bkpData.backupCode).toContain('BKP-')
    expect(bkpData.checksumSha256.length).toBe(64)

    const verifyRes = await fetch(`${BASE}/api/admin/backups/${bkpData.backupCode}/verify`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(verifyRes.status).toBe(200)
    expect((await j(verifyRes)).data.verified).toBe(true)

    // Unconfirmed restore rejected cleanly -> 400
    const badRestore = await fetch(`${BASE}/api/admin/backups/${bkpData.backupCode}/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ confirmRestore: false }),
    })
    expect(badRestore.status).toBe(400)

    // Confirmed restore executes safely -> 200
    const goodRestore = await fetch(`${BASE}/api/admin/backups/${bkpData.backupCode}/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ confirmRestore: true, confirmationPhrase: 'RESTORE_UNIS_BACKUP' }),
    })
    expect(goodRestore.status).toBe(200)
    expect((await j(goodRestore)).data.restored).toBe(true)

    // Clean sanitized data export contains zero password hashes
    const expDataRes = await fetch(`${BASE}/api/admin/backups/export-data`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(expDataRes.status).toBe(200)
    const expJson = await expDataRes.text()
    expect(expJson).not.toContain('passwordHash')

    // Archive inactive 2025-26 year cleanly if present
    if (yearId2025) {
      const archRes = await fetch(`${BASE}/api/admin/backups/archive-academic-year/${yearId2025}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ confirmArchive: true }),
      })
      expect(archRes.status).toBe(200)
    }
  })
})
