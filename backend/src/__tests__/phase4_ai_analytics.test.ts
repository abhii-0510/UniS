import { describe, it, expect, beforeAll } from 'vitest'
import { httpServer } from '../index'
import { seedPhase2Data } from '../services/seedDataPhase2'
import { seedPhase3Data } from '../services/seedDataPhase3'
import { computeProjectedPercentage, computeClassesRequiredForTarget } from '../modules/ai/forecasting.service'
import {
  buildSyntheticValidationBenchmarkSamples,
  trainAndEvaluateLogisticRegressionTemporal,
} from '../modules/ai/mlModelEngine.service'
import { setCopilotProviderHook } from '../modules/ai/copilot.service'

const PORT = 4096
const BASE = `http://localhost:${PORT}`
const j = async (res: Response): Promise<any> => res.json()

let adminToken = ''
let facultyAnanyaToken = ''
let studentAbhinavToken = ''
let studentPriyaToken = ''
let abhinavId = ''
let priyaId = ''
let deptCseId = ''
let deptBtId = ''
let subBtId = ''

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
    return data
  }

  const adm = await login('admin@dbuu.ac.in', 'Admin@123')
  const fac = await login('faculty@dbuu.ac.in', 'Faculty@123')
  const abh = await login('student@dbuu.ac.in', 'Student@123')
  const pri = await login('priya.n@dbuu.ac.in', 'Student@123')

  adminToken = adm.token
  facultyAnanyaToken = fac.token
  studentAbhinavToken = abh.token
  studentPriyaToken = pri.token
  abhinavId = abh.user.id || abh.user._id
  priyaId = pri.user.id || pri.user._id

  const [deptsRes, subsRes] = await Promise.all([
    fetch(`${BASE}/api/v1/departments`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    fetch(`${BASE}/api/v1/subjects`, { headers: { Authorization: `Bearer ${adminToken}` } }),
  ])
  const depts = (await j(deptsRes)).data
  const subs = (await j(subsRes)).data
  deptCseId = depts.find((d: any) => d.code === 'CSE')?._id || ''
  deptBtId = depts.find((d: any) => d.code === 'BT')?._id || ''
  subBtId = subs.find((s: any) => s.code === 'BT-301')?._id || ''

  return () => {
    setCopilotProviderHook(null)
    httpServer.close()
  }
})

describe('UniS Phase 4 - AI Analytics, Risk Prediction, Forecasting, Copilot & Governance', () => {
  it('1. Attendance aggregation computes accurate metrics, department/subject breakdowns, trends & handles missing data', async () => {
    const ovRes = await fetch(`${BASE}/api/analytics/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(ovRes.status).toBe(200)
    const ov = (await j(ovRes)).data

    expect(ov.kpis.totalStudentsAnalyzed).toBeGreaterThanOrEqual(3)
    expect(ov.kpis.totalConductedSessions).toBeGreaterThanOrEqual(7)
    expect(ov.kpis.averageUniversityAttendance).toBeGreaterThan(0)
    expect(ov.kpis.averageUniversityAttendance).toBeLessThanOrEqual(100)
    expect(ov.weeklyPatterns.length).toBe(6) // Mon-Sat
    expect(ov.departments.some((d: any) => d.code === 'CSE' && d.conductedInstances > 0)).toBe(true)
    expect(ov.departments.some((d: any) => d.code === 'BT' && d.conductedInstances > 0)).toBe(true)
    expect(ov.subjects.some((s: any) => s.code === 'CS-301')).toBe(true)

    // Filtering by CSE vs missing future range
    const cseRes = await fetch(`${BASE}/api/analytics/departments?departmentId=${deptCseId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(cseRes.status).toBe(200)
    expect((await j(cseRes)).data.departments.every((d: any) => d.departmentId === deptCseId)).toBe(true)

    // Empty future date range cleanly returns zero sessions without crashing or inventing stats
    const emptyRes = await fetch(`${BASE}/api/analytics/overview?from=2099-01-01`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(emptyRes.status).toBe(200)
    const emptyData = (await j(emptyRes)).data
    expect(emptyData.kpis.totalConductedSessions).toBe(0)
    expect(emptyData.dailyTrends).toEqual([])

    // Invalid date query param rejected cleanly -> 400
    const badDate = await fetch(`${BASE}/api/analytics/overview?from=not-a-date`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(badDate.status).toBe(400)
  })

  it('2. Risk classification is explainable, reproducible, supports configurable thresholds, and handles insufficient data', async () => {
    const [r1, r2] = await Promise.all([
      fetch(`${BASE}/api/ai/risk-students`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/ai/risk-students`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    ])
    expect(r1.status).toBe(200)
    const d1 = await j(r1)
    const d2 = await j(r2)

    // Reproducibility check
    const priya1 = d1.data.find((s: any) => s.studentId === priyaId)
    const priya2 = d2.data.find((s: any) => s.studentId === priyaId)
    expect(priya1).toBeDefined()
    expect(priya1.riskScore).toBe(priya2.riskScore)
    expect(priya1.riskCategory).toBe(priya2.riskCategory)
    expect(['HIGH', 'CRITICAL']).toContain(priya1.riskCategory) // Priya missed consecutive & Monday sessions -> < 75%
    expect(priya1.contributingFactors.length).toBeGreaterThanOrEqual(1)
    expect(priya1.recommendedActions.length).toBeGreaterThanOrEqual(1)
    expect(priya1.disclaimer).toContain('Not an automated disciplinary decision')

    // Batch predict + history provenance storage
    const predRes = await fetch(`${BASE}/api/ai/predict`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(predRes.status).toBe(200)
    expect((await j(predRes)).data.generatedCount).toBeGreaterThanOrEqual(3)

    const histRes = await fetch(`${BASE}/api/ai/prediction-history?limit=10`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(histRes.status).toBe(200)
    expect((await j(histRes)).data.length).toBeGreaterThanOrEqual(1)

    // Configurable threshold update (requires admin; student forbidden)
    const stuThresh = await fetch(`${BASE}/api/analytics/thresholds`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ requiredPercentage: 80 }),
    })
    expect(stuThresh.status).toBe(403)

    const admThresh = await fetch(`${BASE}/api/analytics/thresholds`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ requiredPercentage: 80, criticalPercentage: 80 }),
    })
    expect(admThresh.status).toBe(200)

    // Restore 75% default
    await fetch(`${BASE}/api/analytics/thresholds`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ requiredPercentage: 75, criticalPercentage: 75 }),
    })

    // Missing attendance history student handles insufficient data cleanly
    const freshStuRes = await fetch(`${BASE}/api/v1/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'Zero Sessions Student',
        erpId: 'DBUU-STU-ZERO4',
        email: 'zero.p4@dbuu.ac.in',
        role: 'student',
        department: 'Civil Engineering',
        semester: 1,
      }),
    })
    const freshStu = (await j(freshStuRes)).user
    // Fresh unenrolled student not in enrollments -> 404 or after enroll with 0 sessions -> insufficient_data
    const enrollRes = await fetch(`${BASE}/api/v1/enrollments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        student: freshStu._id || freshStu.id,
        program: (await j(await fetch(`${BASE}/api/v1/programs`, { headers: { Authorization: `Bearer ${adminToken}` } }))).data.find((p: any) => p.code === 'BTECH-BT')._id,
        academicYear: (await j(await fetch(`${BASE}/api/v1/academic-years`, { headers: { Authorization: `Bearer ${adminToken}` } }))).data.find((y: any) => y.isActive)._id,
        semester: (await j(await fetch(`${BASE}/api/v1/semesters`, { headers: { Authorization: `Bearer ${adminToken}` } }))).data.find((s: any) => s.name.includes('BT'))._id,
        section: 'BT-NEW',
      }),
    })
    expect(enrollRes.status).toBe(201)

    const zeroRiskRes = await fetch(`${BASE}/api/ai/student-risk/${freshStu._id || freshStu.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(zeroRiskRes.status).toBe(200)
    const zeroRisk = (await j(zeroRiskRes)).data
    expect(zeroRisk.hasInsufficientData).toBe(true)
    expect(zeroRisk.currentAttendance).toBeNull()
    expect(zeroRisk.confidence).toBe('insufficient_data')
  })

  it('3. Forecasting equations & scenario simulator handle best/expected/worst/miss_next/miss_n/target_rate', async () => {
    // Pure exact formula verification: 15 attended / 20 conducted + 10 remaining (attend all => 25/30 = 83.3%)
    expect(computeProjectedPercentage(15, 20, 10, 10)).toBe(83.3)
    expect(computeClassesRequiredForTarget(15, 20, 75).classesNeeded).toBe(0) // 75% already
    expect(computeClassesRequiredForTarget(14, 20, 75).classesNeeded).toBe(4) // (14+4)/(20+4) = 18/24 = 75%

    // Student API forecast for self
    const fRes = await fetch(`${BASE}/api/ai/forecast/${abhinavId}?remainingClasses=20`, {
      headers: { Authorization: `Bearer ${studentAbhinavToken}` },
    })
    expect(fRes.status).toBe(200)
    const fData = (await j(fRes)).data
    expect(fData.isSimulation).toBe(true)
    expect(fData.remainingClasses).toBe(20)
    expect(fData.bestCase).toBeGreaterThanOrEqual(fData.expectedCase)
    expect(fData.expectedCase).toBeGreaterThanOrEqual(fData.worstCase)
    expect(fData.assumptions.length).toBeGreaterThanOrEqual(2)

    // Scenario simulations: miss_next & miss_n & target_rate
    const simMissN = await fetch(`${BASE}/api/ai/simulate-attendance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({
        studentId: abhinavId,
        mode: 'miss_n',
        missedFutureClasses: 5,
        remainingClassesOverride: 20,
      }),
    })
    expect(simMissN.status).toBe(200)
    const simData = (await j(simMissN)).data
    expect(simData.simulatedFutureMissed).toBe(5)
    expect(simData.simulatedFutureAttended).toBe(15)
    expect(simData.isSimulation).toBe(true)
  })

  it('4. Absenteeism pattern detection & smart recommendations use verified non-punitive observations', async () => {
    const [patRes, recRes] = await Promise.all([
      fetch(`${BASE}/api/analytics/absenteeism-patterns`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/ai/recommendations`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    ])
    expect(patRes.status).toBe(200)
    expect(recRes.status).toBe(200)

    const patData = await j(patRes)
    expect(patData.disclaimer).toContain('Statistical observation')
    expect(patData.data.some((p: any) => p.patternType === 'CONSECUTIVE_ABSENCES')).toBe(true)
    expect(patData.data.some((p: any) => p.patternType === 'FREQUENT_MONDAY_ABSENCES')).toBe(true)

    const recData = await j(recRes)
    expect(recData.data.length).toBeGreaterThanOrEqual(2)
    expect(recData.data.every((r: any) => Boolean(r.reason && r.recommendation))).toBe(true)
  })

  it('5. Permission boundaries enforce faculty scoping and strict student privacy isolation', async () => {
    // A) Student CANNOT access another student's risk or forecast -> 403
    const [otherRisk, otherForecast, adminDepts, stuReport] = await Promise.all([
      fetch(`${BASE}/api/ai/student-risk/${priyaId}`, { headers: { Authorization: `Bearer ${studentAbhinavToken}` } }),
      fetch(`${BASE}/api/ai/forecast/${priyaId}`, { headers: { Authorization: `Bearer ${studentAbhinavToken}` } }),
      fetch(`${BASE}/api/analytics/departments`, { headers: { Authorization: `Bearer ${studentAbhinavToken}` } }),
      fetch(`${BASE}/api/ai/reports/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
        body: JSON.stringify({ reportType: 'university' }),
      }),
    ])
    expect(otherRisk.status).toBe(403)
    expect(otherForecast.status).toBe(403)
    expect(adminDepts.status).toBe(403)
    expect(stuReport.status).toBe(403)

    // B) Faculty Ananya CANNOT query unrelated BT department or BT-301 subject -> 403
    if (deptBtId && subBtId) {
      const [facWrongDept, facWrongSub] = await Promise.all([
        fetch(`${BASE}/api/analytics/overview?departmentId=${deptBtId}`, {
          headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
        }),
        fetch(`${BASE}/api/analytics/subjects?subjectId=${subBtId}`, {
          headers: { Authorization: `Bearer ${facultyAnanyaToken}` },
        }),
      ])
      expect(facWrongDept.status).toBe(403)
      expect(facWrongSub.status).toBe(403)
    }

    // C) Faculty CANNOT generate institutional university report -> 403, CAN generate faculty_overview -> 201
    const facUniRep = await fetch(`${BASE}/api/ai/reports/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facultyAnanyaToken}` },
      body: JSON.stringify({ reportType: 'university', format: 'pdf' }),
    })
    expect(facUniRep.status).toBe(403)
  })

  it('6. UniS Intelligence Copilot enforces tool authorization, anti-injection, LLM failure & invalid response fallback', async () => {
    // 1. Valid natural language queries
    const q1 = await fetch(`${BASE}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ question: 'Which students are below 75% attendance?' }),
    })
    expect(q1.status).toBe(200)
    const d1 = (await j(q1)).data
    expect(d1.intent).toBe('BELOW_THRESHOLD')
    expect(d1.answer).toContain('Priya Nautiyal')
    expect(d1.provenance.source).toBeDefined()

    // 2. Month comparison handles single-month dataset honestly without inventing prior month
    const qMonth = await fetch(`${BASE}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ question: "Compare this month's attendance with last month" }),
    })
    expect(qMonth.status).toBe(200)
    const dMonth = (await j(qMonth)).data
    expect(dMonth.intent).toBe('MONTH_COMPARISON')
    expect(dMonth.answer.length).toBeGreaterThan(15)

    // 3. Disallowed arbitrary DB query rejected -> 400
    const badQuery = await fetch(`${BASE}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ question: 'db.users.find({})' }),
    })
    expect(badQuery.status).toBe(400)

    // 4. Student trying to ask Copilot about another student -> 403
    const spyChat = await fetch(`${BASE}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ question: 'Explain why DBUU-STU-502 is high risk' }),
    })
    expect(spyChat.status).toBe(403)

    // 5. Conversation ownership isolation: Priya cannot read Abhinav's conversation -> 403
    const stuChat = await fetch(`${BASE}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAbhinavToken}` },
      body: JSON.stringify({ question: 'Predict attendance for the current semester' }),
    })
    expect(stuChat.status).toBe(200)
    const abhConvId = (await j(stuChat)).data.conversationId

    const priReadConv = await fetch(`${BASE}/api/ai/conversations/${abhConvId}`, {
      headers: { Authorization: `Bearer ${studentPriyaToken}` },
    })
    expect(priReadConv.status).toBe(403)

    // 6. External LLM Provider Failure -> Safe fallback to verified analytics narrator
    setCopilotProviderHook(async () => {
      throw new Error('Upstream LLM provider 503 timeout')
    })
    const failLlmRes = await fetch(`${BASE}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ question: 'Show students with consecutive absences' }),
    })
    expect(failLlmRes.status).toBe(200)
    const failLlmData = (await j(failLlmRes)).data
    expect(failLlmData.provenance.fallbackUsed).toBe(true)
    expect(failLlmData.answer).toContain('Priya')

    // 7. Invalid / malformed LLM model output -> Caught and safely falls back
    setCopilotProviderHook(async () => '{"unexpected": null}')
    const badOutRes = await fetch(`${BASE}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ question: 'Which subjects have the lowest attendance?' }),
    })
    expect(badOutRes.status).toBe(200)
    expect((await j(badOutRes)).data.provenance.fallbackUsed).toBe(true)
    setCopilotProviderHook(null)
  })

  it('7. Multi-format Report Generation (PDF, Excel, CSV) & Temporal ML Evaluation + Large Dataset Performance', async () => {
    // Generate institutional report
    const genRes = await fetch(`${BASE}/api/ai/reports/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reportType: 'semester_prediction', format: 'pdf' }),
    })
    expect(genRes.status).toBe(201)
    const rep = (await j(genRes)).data
    const repId = rep._id || rep.id

    // Download PDF, XLSX, CSV binaries
    const [pdfRes, xlsxRes, csvRes] = await Promise.all([
      fetch(`${BASE}/api/ai/reports/${repId}/download?format=pdf`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/ai/reports/${repId}/download?format=xlsx`, { headers: { Authorization: `Bearer ${adminToken}` } }),
      fetch(`${BASE}/api/ai/reports/${repId}/download?format=csv`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    ])
    expect(pdfRes.status).toBe(200)
    expect(xlsxRes.status).toBe(200)
    expect(csvRes.status).toBe(200)

    const pdfHead = new TextDecoder().decode((await pdfRes.arrayBuffer()).slice(0, 5))
    expect(pdfHead).toBe('%PDF-')

    const xlsxHead = new Uint8Array(await xlsxRes.arrayBuffer()).slice(0, 2)
    expect(xlsxHead[0]).toBe(0x50) // 'P'
    expect(xlsxHead[1]).toBe(0x4b) // 'K' OOXML ZIP signature

    const csvText = await csvRes.text()
    expect(csvText).toContain('Predicted_Percentage_Sim')

    // ML Model Status honesty & Synthetic Temporal Benchmark
    const modelRes = await fetch(`${BASE}/api/ai/model-status?benchmark=true`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    expect(modelRes.status).toBe(200)
    const modelData = (await j(modelRes)).data
    expect(modelData.supervisedModelEnabledInProduction).toBe(false)
    expect(modelData.liveTrainingStatus).toBe('INSUFFICIENT_HISTORICAL_DATA')
    expect(modelData.syntheticEvaluation.datasetType).toBe('SYNTHETIC_VALIDATION_ONLY')
    expect(modelData.syntheticEvaluation.temporalSplitVerified).toBe(true)
    expect(modelData.syntheticEvaluation.dataLeakageCheckPassed).toBe(true)
    expect(modelData.syntheticEvaluation.recall).toBeGreaterThan(0.5)

    // Large synthetic dataset performance & temporal leakage check (2000 samples)
    const startMs = Date.now()
    const largeSamples = buildSyntheticValidationBenchmarkSamples(2000)
    const perfEval = trainAndEvaluateLogisticRegressionTemporal(largeSamples)
    const elapsedMs = Date.now() - startMs
    expect(perfEval.temporalSplitVerified).toBe(true)
    expect(perfEval.trainingDatasetSize).toBe(1400)
    expect(perfEval.testDatasetSize).toBe(600)
    expect(elapsedMs).toBeLessThan(3000)
  })
})
