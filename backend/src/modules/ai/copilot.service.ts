import { v4 as uuidv4 } from 'uuid'
import { AIConversationModel } from '../../models/AIConversation.model'
import { isDbConnected } from '../../config/db'
import { AppValidationError } from '../../services/academicService'
import { ActorContext } from './ai.types'
import { analyticsAggregationService, normalizeRole, phase4Store } from './analyticsAggregation.service'
import { riskPredictionService } from './riskPrediction.service'
import { absenteeismDetectionService } from './absenteeismDetection.service'
import { forecastingService } from './forecasting.service'
import { recommendationService } from './recommendation.service'

export type CopilotIntent =
  | 'BELOW_THRESHOLD'
  | 'RISK_STUDENTS'
  | 'LOWEST_SUBJECTS'
  | 'MONTH_COMPARISON'
  | 'MOST_IMPROVED'
  | 'CONSECUTIVE_ABSENCES'
  | 'PREDICT_SEMESTER'
  | 'SECTIONS_ATTENTION'
  | 'DEPARTMENT_SUMMARY'
  | 'EXPLAIN_STUDENT_RISK'
  | 'ABSENTEEISM_PATTERNS'
  | 'RECOMMENDATIONS'
  | 'OVERVIEW'
  | 'DISALLOWED_RAW_QUERY'

// Optional hook for external LLM provider synthesis (Gemini / OpenAI) + deterministic testability
export type ExternalLLMSynthesizer = (params: {
  question: string
  intent: CopilotIntent
  role: string
  verifiedSummary: Record<string, any>
}) => Promise<string>

let externalProviderHook: ExternalLLMSynthesizer | null = null

export function setCopilotProviderHook(fn: ExternalLLMSynthesizer | null) {
  externalProviderHook = fn
}

function classifyIntent(question: string): {
  intent: CopilotIntent
  threshold?: number
  riskFilter?: string
  departmentHint?: string
  studentHint?: string
} {
  const q = question.toLowerCase().trim()

  // Reject arbitrary DB query/injection attempts cleanly before touching data
  if (
    /\b(db\.\w+\.|drop\s+table|delete\s+from|find\s*\(\s*\{|\$where|\$gt|\$ne|select\s+\*\s+from|execute\s+sql)\b/i.test(
      question
    )
  ) {
    return { intent: 'DISALLOWED_RAW_QUERY' }
  }

  // Extract custom threshold e.g. "below 80%" or "under 75%"
  const pctMatch = q.match(/(?:below|under|<|less than)\s*(\d{1,3})\s*%?/)
  const threshold = pctMatch ? Math.min(100, Math.max(1, Number(pctMatch[1]))) : undefined

  // Department hint
  let departmentHint: string | undefined
  if (/\bcse\b|computer science/.test(q)) departmentHint = 'CSE'
  else if (/\bbt\b|biotech/.test(q)) departmentHint = 'BT'
  else if (/\bme\b|mechanical/.test(q)) departmentHint = 'ME'
  else if (/\bce\b|civil/.test(q)) departmentHint = 'CE'

  // Specific student hint (universal ERP ID pattern or why-explanation)
  const erpMatch = question.match(/\b[A-Z]{2,8}-[A-Z]+-\d+\b/i)
  if (erpMatch || (/why\b/.test(q) && /risk|marked|attendance/.test(q)) || /explain.*student/.test(q)) {
    return {
      intent: 'EXPLAIN_STUDENT_RISK',
      studentHint: erpMatch ? erpMatch[0].toUpperCase() : question,
      departmentHint,
    }
  }

  if (threshold !== undefined || /below\s+\d+|shortage|defaulter/.test(q)) {
    return { intent: 'BELOW_THRESHOLD', threshold: threshold ?? 75, departmentHint }
  }
  if (/consecutive|absent.*streak|streak/.test(q)) {
    return { intent: 'CONSECUTIVE_ABSENCES', departmentHint }
  }
  if (/pattern|monday|friday|late arrival|irregular|absenteeism/.test(q)) {
    return { intent: 'ABSENTEEISM_PATTERNS', departmentHint }
  }
  if (/high risk|critical risk|moderate risk|at risk|at-risk|risk students/.test(q)) {
    const riskFilter = q.includes('critical')
      ? 'CRITICAL'
      : q.includes('high')
      ? 'HIGH'
      : q.includes('moderate')
      ? 'MODERATE'
      : 'AT_RISK'
    return { intent: 'RISK_STUDENTS', riskFilter, departmentHint }
  }
  if (/subject.*lowest|lowest.*subject|worst.*subject|which subjects/.test(q)) {
    return { intent: 'LOWEST_SUBJECTS', departmentHint }
  }
  if (/month|compare.*last month|month-over-month|mom/.test(q)) {
    return { intent: 'MONTH_COMPARISON', departmentHint }
  }
  if (/improv/.test(q)) {
    return { intent: 'MOST_IMPROVED', departmentHint }
  }
  if (/predict|forecast|end of semester|semester attendance|project/.test(q)) {
    return { intent: 'PREDICT_SEMESTER', departmentHint }
  }
  if (/section.*attention|which sections|sections need/.test(q)) {
    return { intent: 'SECTIONS_ATTENTION', departmentHint }
  }
  if (/department|dept summary|summary for my department/.test(q)) {
    return { intent: 'DEPARTMENT_SUMMARY', departmentHint }
  }
  if (/recommend|action|interven/.test(q)) {
    return { intent: 'RECOMMENDATIONS', departmentHint }
  }

  return { intent: 'OVERVIEW', departmentHint }
}

/**
 * Optional server-side external LLM narrator using minimized aggregate facts only.
 * Never receives student GPS coordinates, passwords, emails, or phone numbers.
 */
async function callConfiguredLLM(params: {
  question: string
  intent: CopilotIntent
  role: string
  verifiedSummary: Record<string, any>
}): Promise<{ text: string; provider: string; fallbackUsed: boolean; providerError?: string }> {
  const sanitizedFacts = JSON.stringify(params.verifiedSummary)

  // 1. Custom injectable hook (tests / custom provider adapters)
  if (externalProviderHook) {
    try {
      const out = await externalProviderHook(params)
      if (!out || typeof out !== 'string' || out.trim().length < 10) {
        throw new Error('Invalid or empty LLM provider response')
      }
      if (/undefined|null|NaN|\{.*\}/.test(out) && out.trim().startsWith('{')) {
        throw new Error('Malformed JSON response from LLM provider')
      }
      return { text: out.trim(), provider: 'external-llm-provider', fallbackUsed: false }
    } catch (err: any) {
      return {
        text: '',
        provider: 'unis-grounded-narrator-v1',
        fallbackUsed: true,
        providerError: err?.message || 'LLM provider failed',
      }
    }
  }

  // 2. Optional live Gemini / OpenAI REST synthesis if key & opt-in flag are configured
  const geminiKey = process.env.GEMINI_API_KEY
  if (geminiKey && process.env.AI_EXTERNAL_LLM_ENABLED === 'true') {
    try {
      const prompt = [
        'You are UniS Intelligence, an academic attendance analytics assistant.',
        'STRICT RULES: Use ONLY the verified JSON numbers below. Never invent student names, percentages, or counts. If data is empty, state that clearly.',
        `User role scope: ${params.role}`,
        `Question: ${params.question}`,
        `Verified Backend Results: ${sanitizedFacts}`,
      ].join('\n\n')

      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 8000)
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.1, maxOutputTokens: 350 },
          }),
        }
      )
      clearTimeout(timer)
      if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`)
      const data: any = await resp.json()
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
      if (!text || typeof text !== 'string' || !text.trim()) {
        throw new Error('Empty Gemini text response')
      }
      return { text: text.trim(), provider: 'gemini-2.0-flash-grounded', fallbackUsed: false }
    } catch (err: any) {
      return {
        text: '',
        provider: 'unis-grounded-narrator-v1',
        fallbackUsed: true,
        providerError: err?.message || 'External LLM provider error',
      }
    }
  }

  return {
    text: '',
    provider: 'unis-grounded-narrator-v1',
    fallbackUsed: false,
  }
}

export const copilotService = {
  async askQuestion(
    actor: ActorContext,
    params: { question: string; conversationId?: string }
  ) {
    const question = (params.question || '').trim()
    if (!question) {
      throw new AppValidationError('Question cannot be empty.', 400)
    }

    const role = normalizeRole(actor.role)
    if (role === 'other') {
      throw new AppValidationError('Unauthorized role for UniS Intelligence access.', 403)
    }

    const classified = classifyIntent(question)

    if (classified.intent === 'DISALLOWED_RAW_QUERY') {
      throw new AppValidationError(
        'Refused: Arbitrary database queries are disallowed. Ask a natural language attendance analytics question within your authorized scope.',
        400
      )
    }

    // Load departments to resolve department hints safely
    const dataset = await analyticsAggregationService.loadRawDataset()
    let resolvedDeptId: string | undefined
    if (classified.departmentHint) {
      const matched = dataset.depts.find(
        (d: any) =>
          String(d.code).toUpperCase() === classified.departmentHint ||
          String(d.name).toLowerCase().includes(classified.departmentHint!.toLowerCase())
      )
      if (matched) resolvedDeptId = String(matched._id || matched.id)
    }

    // Check explicit cross-student leakage attempt by students
    if (role === 'student' && /\b[A-Z]{2,8}-STU-\d+\b/i.test(question)) {
      const allUsers = await analyticsAggregationService.loadRawDataset().then((d) => d.users)
      const selfUser = allUsers.find((u: any) => String(u._id || u.id) === actor.userId)
      const askedErp = question.match(/\b[A-Z]{2,8}-STU-\d+\b/i)?.[0].toUpperCase()
      if (selfUser && askedErp && askedErp !== String(selfUser.erpId || '').toUpperCase()) {
        throw new AppValidationError(
          'Forbidden: Students can only query their own attendance and projections.',
          403
        )
      }
    }

    // Run permission-validated deterministic backend tools
    const filters = resolvedDeptId ? { departmentId: resolvedDeptId } : {}
    const aggregates = await analyticsAggregationService.computeAggregates(actor, filters)
    const riskData = await riskPredictionService.listRiskStudents(actor, filters)
    const patternsData = await absenteeismDetectionService.detectPatterns(actor, filters)

    let groundedAnswer = ''
    const charts: any[] = []
    const tables: any[] = []
    let verifiedSummary: Record<string, any> = {}

    if (classified.intent === 'BELOW_THRESHOLD') {
      const thresh = classified.threshold ?? 75
      const matches = riskData.students.filter(
        (s) => !s.hasInsufficientData && (s.currentAttendance ?? 100) < thresh
      )
      verifiedSummary = {
        threshold: thresh,
        matchCount: matches.length,
        students: matches.map((m) => ({
          name: m.studentName,
          erpId: m.erpId,
          section: m.section,
          currentAttendance: m.currentAttendance,
          riskCategory: m.riskCategory,
        })),
      }
      if (matches.length === 0) {
        groundedAnswer = `No students in your authorized scope currently fall below ${thresh}% attendance (${riskData.students.length} evaluated, ${aggregates.studentsWithDataCount} with conducted records).`
      } else {
        groundedAnswer = `Found ${matches.length} student(s) below ${thresh}% attendance: ${matches
          .map((m) => `${m.studentName} (${m.erpId}) at ${m.currentAttendance}% [${m.riskCategory}]`)
          .join('; ')}.`
        tables.push({
          title: `Students Below ${thresh}% Attendance`,
          columns: ['Student', 'ERP ID', 'Section', 'Current %', 'Risk Level'],
          rows: matches.map((m) => [
            m.studentName,
            m.erpId,
            m.section,
            `${m.currentAttendance}%`,
            m.riskCategory,
          ]),
        })
      }
    } else if (classified.intent === 'RISK_STUDENTS') {
      const rf = classified.riskFilter
      const matches = riskData.students.filter((s) =>
        rf === 'AT_RISK'
          ? s.riskCategory === 'HIGH' || s.riskCategory === 'CRITICAL'
          : s.riskCategory === rf
      )
      verifiedSummary = {
        riskFilter: rf,
        matchCount: matches.length,
        distribution: riskData.distribution,
        students: matches.map((m) => ({
          name: m.studentName,
          erpId: m.erpId,
          department: m.departmentName,
          currentAttendance: m.currentAttendance,
          predictedAttendance: m.predictedAttendance,
          riskCategory: m.riskCategory,
          riskScore: m.riskScore,
        })),
      }
      groundedAnswer =
        matches.length === 0
          ? `There are currently 0 students classified as ${rf === 'AT_RISK' ? 'HIGH or CRITICAL' : rf} risk in your authorized scope.`
          : `Found ${matches.length} ${rf === 'AT_RISK' ? 'HIGH / CRITICAL' : rf} risk student(s): ${matches
              .map(
                (m) =>
                  `${m.studentName} (${m.erpId}, ${m.departmentName}) — current ${m.currentAttendance}%, projected ${m.predictedAttendance}%, risk score ${m.riskScore}/100`
              )
              .join('; ')}.`
      if (matches.length > 0) {
        tables.push({
          title: `Risk Assessment (${rf})`,
          columns: ['Student', 'Department', 'Current %', 'Projected %', 'Risk', 'Score'],
          rows: matches.map((m) => [
            `${m.studentName} (${m.erpId})`,
            m.departmentName,
            `${m.currentAttendance}%`,
            `${m.predictedAttendance}%`,
            m.riskCategory,
            `${m.riskScore}/100`,
          ]),
        })
      }
    } else if (classified.intent === 'LOWEST_SUBJECTS') {
      const withData = aggregates.subjects.filter((s) => s.conductedInstances > 0)
      verifiedSummary = { subjects: withData.slice(0, 6) }
      if (withData.length === 0) {
        groundedAnswer = 'Insufficient subject attendance records to rank subject turnout yet.'
      } else {
        const lowest = withData[0]
        groundedAnswer = `Lowest recorded subject attendance is ${lowest.code} (${lowest.name}) at ${lowest.averageAttendance}% across ${lowest.conductedInstances} student-class instances. Summary: ${withData
          .slice(0, 4)
          .map((s) => `${s.code}: ${s.averageAttendance}%`)
          .join(', ')}.`
        charts.push({
          type: 'bar',
          title: 'Subject-Wise Attendance (%)',
          xKey: 'code',
          yKey: 'averageAttendance',
          data: withData,
        })
      }
    } else if (classified.intent === 'MONTH_COMPARISON') {
      const m = aggregates.monthlyTrends
      verifiedSummary = { monthsCount: m.length, monthlyTrends: m }
      if (m.length === 0) {
        groundedAnswer = 'No monthly attendance records are available yet to compare months.'
      } else if (m.length === 1) {
        groundedAnswer = `Only 1 calendar month (${m[0].month}: ${m[0].attendanceRate}% across ${m[0].total} class records) exists in recorded history, so a previous-month comparison cannot be calculated without fabricating data.`
      } else {
        const prev = m[m.length - 2]
        const curr = m[m.length - 1]
        const diff = Number((curr.attendanceRate - prev.attendanceRate).toFixed(1))
        groundedAnswer = `${curr.month} recorded ${curr.attendanceRate}% (${curr.total} instances) vs ${prev.month} at ${prev.attendanceRate}% (${prev.total} instances) — a change of ${diff >= 0 ? '+' : ''}${diff} percentage points.`
        charts.push({
          type: 'line',
          title: 'Monthly Attendance Comparison (%)',
          xKey: 'month',
          yKey: 'attendanceRate',
          data: m,
        })
      }
    } else if (classified.intent === 'MOST_IMPROVED') {
      const improved = aggregates.ctx.profiles
        .filter((p) => p.conductedClasses >= 2 && p.trendDelta !== null && p.trendDelta > 0)
        .sort((a, b) => (b.trendDelta || 0) - (a.trendDelta || 0))
      verifiedSummary = {
        improvedCount: improved.length,
        students: improved.map((p) => ({
          name: p.studentName,
          erpId: p.erpId,
          prior: p.priorAttendance,
          recent: p.recentAttendance,
          delta: p.trendDelta,
        })),
      }
      if (improved.length === 0) {
        groundedAnswer =
          'No students currently exhibit a positive multi-session improvement delta in the selected scope (either stable 100% turnout or insufficient multi-window history).'
      } else {
        groundedAnswer = `Most improved student(s): ${improved
          .slice(0, 5)
          .map(
            (p) =>
              `${p.studentName} (${p.erpId}): +${p.trendDelta}% (${p.priorAttendance}% → ${p.recentAttendance}%)`
          )
          .join('; ')}.`
      }
    } else if (classified.intent === 'CONSECUTIVE_ABSENCES') {
      const streaks = patternsData.patterns.filter((p) => p.patternType === 'CONSECUTIVE_ABSENCES')
      verifiedSummary = { count: streaks.length, patterns: streaks }
      if (streaks.length === 0) {
        groundedAnswer = 'No repeated consecutive absence streaks (≥2 classes) detected in the current scope.'
      } else {
        groundedAnswer = `Detected ${streaks.length} consecutive absence pattern(s): ${streaks
          .map((s) => `${s.studentName} (${s.erpId}) — ${s.frequency} (${s.timePeriod})`)
          .join('; ')}.`
        tables.push({
          title: 'Consecutive Absence Observations',
          columns: ['Student', 'Section', 'Frequency', 'Period', 'Severity'],
          rows: streaks.map((s) => [
            `${s.studentName} (${s.erpId})`,
            s.section,
            s.frequency,
            s.timePeriod,
            s.severity.toUpperCase(),
          ]),
        })
      }
    } else if (classified.intent === 'ABSENTEEISM_PATTERNS') {
      verifiedSummary = { summary: patternsData.summary, patterns: patternsData.patterns.slice(0, 8) }
      groundedAnswer =
        patternsData.patterns.length === 0
          ? 'No statistical absenteeism patterns detected in the current dataset.'
          : `Identified ${patternsData.patterns.length} statistical attendance pattern(s): ${patternsData.patterns
              .slice(0, 4)
              .map((p) => `${p.studentName} — ${p.detectedPattern} (${p.frequency})`)
              .join('; ')}. Note: Statistical observations only, not misconduct conclusions.`
    } else if (classified.intent === 'PREDICT_SEMESTER') {
      if (role === 'student') {
        const forecast = await forecastingService.getStudentForecast(actor.userId, actor, {})
        verifiedSummary = {
          currentAttendance: forecast.currentAttendance,
          bestCase: forecast.bestCase,
          expectedCase: forecast.expectedCase,
          worstCase: forecast.worstCase,
          remainingClasses: forecast.remainingClasses,
        }
        groundedAnswer =
          forecast.currentAttendance === null
            ? 'No completed sessions recorded yet for your account to build a semester projection.'
            : `Your current attendance is ${forecast.currentAttendance}% (${forecast.attendedClasses}/${forecast.conductedClasses} classes). Across an estimated ${forecast.remainingClasses} remaining classes: Expected projection is ${forecast.expectedCase}%, Best-case is ${forecast.bestCase}%, Worst-case is ${forecast.worstCase}%. (Simulation under stated assumptions, not guaranteed.)`
      } else {
        const withProj = riskData.students.filter((s) => s.predictedAttendance !== null)
        const avgProj =
          withProj.length > 0
            ? Number(
                (withProj.reduce((s, x) => s + (x.predictedAttendance || 0), 0) / withProj.length).toFixed(1)
              )
            : 0
        verifiedSummary = {
          analyzedStudents: withProj.length,
          currentAverage: aggregates.averageAttendance,
          projectedAverage: avgProj,
          distribution: riskData.distribution,
        }
        groundedAnswer =
          withProj.length === 0
            ? 'Insufficient conducted session history to project end-of-semester turnout.'
            : `Across ${withProj.length} students with recorded classes: Current average attendance is ${aggregates.averageAttendance}% and baseline statistical projected semester average is ${avgProj}% (Risk breakdown — Low: ${riskData.distribution.LOW}, Moderate: ${riskData.distribution.MODERATE}, High: ${riskData.distribution.HIGH}, Critical: ${riskData.distribution.CRITICAL}).`
        charts.push({
          type: 'line',
          title: 'Historical vs Projected Trajectory (%)',
          xKey: 'label',
          yKey: 'predicted',
          data: aggregates.historicalVsPredicted,
        })
      }
    } else if (classified.intent === 'SECTIONS_ATTENTION') {
      const secMap = new Map<string, typeof riskData.students>()
      for (const s of riskData.students) {
        const key = `${s.programCode} ${s.section}`
        if (!secMap.has(key)) secMap.set(key, [])
        secMap.get(key)!.push(s)
      }
      const secRows = Array.from(secMap.entries()).map(([sec, list]) => {
        const valid = list.filter((x) => x.currentAttendance !== null)
        const avg =
          valid.length > 0
            ? Number((valid.reduce((s, x) => s + (x.currentAttendance || 0), 0) / valid.length).toFixed(1))
            : null
        const atRisk = valid.filter((x) => x.riskCategory === 'HIGH' || x.riskCategory === 'CRITICAL').length
        return { section: sec, avgAttendance: avg, atRiskCount: atRisk, studentCount: list.length }
      })
      const attention = secRows.filter((r) => (r.avgAttendance !== null && r.avgAttendance < 85) || r.atRiskCount > 0)
      verifiedSummary = { sections: secRows, needingAttention: attention }
      groundedAnswer =
        attention.length === 0
          ? 'All monitored sections currently maintain satisfactory attendance with 0 high/critical risk students.'
          : `Section(s) requiring attention: ${attention
              .map((a) => `${a.section} (avg ${a.avgAttendance}%, ${a.atRiskCount} high/critical risk)`)
              .join('; ')}.`
    } else if (classified.intent === 'DEPARTMENT_SUMMARY') {
      const deptsWithData = aggregates.departments.filter((d) => d.conductedInstances > 0)
      verifiedSummary = { departments: deptsWithData }
      groundedAnswer =
        deptsWithData.length === 0
          ? 'No completed department attendance records exist in your authorized scope yet.'
          : `Department Summary: ${deptsWithData
              .map(
                (d) =>
                  `${d.name} (${d.code}): ${d.averageAttendance}% avg across ${d.analyzedStudents} student(s) (${d.belowThresholdCount} below 75%)`
              )
              .join(' | ')}.`
      charts.push({
        type: 'bar',
        title: 'Department Attendance Comparison (%)',
        xKey: 'code',
        yKey: 'averageAttendance',
        data: deptsWithData,
      })
    } else if (classified.intent === 'EXPLAIN_STUDENT_RISK') {
      const hint = (classified.studentHint || question).toLowerCase()
      const matched =
        role === 'student'
          ? riskData.students[0]
          : riskData.students.find(
              (s) =>
                hint.includes(s.erpId.toLowerCase()) ||
                hint.includes(s.studentName.toLowerCase()) ||
                s.studentName
                  .toLowerCase()
                  .split(' ')
                  .some((part) => part.length > 2 && hint.includes(part))
            )

      if (!matched) {
        groundedAnswer =
          'No matching student was found inside your authorized attendance scope. Specify a valid student name or ERP ID from your department/assigned courses.'
      } else {
        verifiedSummary = {
          studentName: matched.studentName,
          erpId: matched.erpId,
          currentAttendance: matched.currentAttendance,
          predictedAttendance: matched.predictedAttendance,
          riskCategory: matched.riskCategory,
          riskScore: matched.riskScore,
          contributingFactors: matched.contributingFactors,
          recommendedActions: matched.recommendedActions,
        }
        groundedAnswer = `${matched.studentName} (${matched.erpId}) is classified as ${matched.riskCategory} risk (score ${matched.riskScore}/100, current ${matched.currentAttendance}%, projected ${matched.predictedAttendance}%). Contributing factors: ${matched.contributingFactors.join(' ')} Recommended action: ${matched.recommendedActions.join(' ')}`
      }
    } else if (classified.intent === 'RECOMMENDATIONS') {
      const recRes = await recommendationService.generateInsightsAndRecommendations(actor, filters)
      verifiedSummary = { total: recRes.summary.total, topInsights: recRes.insights.slice(0, 4) }
      groundedAnswer =
        recRes.insights.length === 0
          ? 'No urgent attendance interventions are currently triggered.'
          : recRes.insights
              .slice(0, 3)
              .map((i) => `• ${i.title}: ${i.recommendation}`)
              .join(' ')
    } else {
      // OVERVIEW
      verifiedSummary = {
        totalStudentsAnalyzed: aggregates.totalStudentsAnalyzed,
        averageAttendance: aggregates.averageAttendance,
        conductedSessions: aggregates.totalConductedSessions,
        riskDistribution: riskData.distribution,
      }
      groundedAnswer = `Scope Overview (${aggregates.dataSource}): ${aggregates.totalStudentsAnalyzed} student(s) analyzed across ${aggregates.totalConductedSessions} completed session(s) with an average turnout of ${aggregates.averageAttendance}%. Risk breakdown — Low: ${riskData.distribution.LOW}, Moderate: ${riskData.distribution.MODERATE}, High: ${riskData.distribution.HIGH}, Critical: ${riskData.distribution.CRITICAL}.`
    }

    // Optional external LLM synthesis grounded strictly on verifiedSummary with graceful fallback
    const llmRes = await callConfiguredLLM({
      question,
      intent: classified.intent,
      role,
      verifiedSummary,
    })

    const finalText = llmRes.text || groundedAnswer
    const provenance = {
      source: aggregates.dataSource,
      provider: llmRes.provider,
      fallbackUsed: llmRes.fallbackUsed,
      ...(llmRes.providerError ? { providerError: llmRes.providerError } : {}),
      includesSeedData: aggregates.includesSeedData,
      scope: role === 'admin' ? 'institution' : role === 'faculty' ? 'assigned-subjects-only' : 'self-only',
      modelVersion: 'baseline-rule-v1.0',
      timestamp: new Date().toISOString(),
    }

    // Save to AIConversation history
    const conversationId = await this._appendMessages(actor, params.conversationId, question, {
      content: finalText,
      intent: classified.intent,
      verifiedData: verifiedSummary,
      charts,
      tables,
      provenance,
    })

    return {
      conversationId,
      intent: classified.intent,
      answer: finalText,
      verifiedData: verifiedSummary,
      charts,
      tables,
      provenance,
    }
  },

  async _appendMessages(
    actor: ActorContext,
    conversationId: string | undefined,
    question: string,
    assistantMsg: any
  ): Promise<string> {
    const userMsg = { role: 'user' as const, content: question, createdAt: new Date() }
    const botMsg = { role: 'assistant' as const, ...assistantMsg, createdAt: new Date() }

    if (isDbConnected()) {
      try {
        if (conversationId) {
          const existing = await AIConversationModel.findOne({ _id: conversationId, userId: actor.userId })
          if (existing) {
            existing.messages.push(userMsg, botMsg)
            await existing.save()
            return String(existing._id)
          }
        }
        const created = await AIConversationModel.create({
          userId: actor.userId,
          role: actor.role,
          title: question.slice(0, 60),
          messages: [userMsg, botMsg],
        })
        return String(created._id)
      } catch (_e) {}
    }

    if (conversationId) {
      const conv = phase4Store.conversations.find((c) => c.id === conversationId && c.userId === actor.userId)
      if (conv) {
        conv.messages.push(userMsg, botMsg)
        conv.updatedAt = new Date()
        return conv.id
      }
    }

    const newId = `conv-${uuidv4().slice(0, 8)}`
    phase4Store.conversations.unshift({
      _id: newId,
      id: newId,
      userId: actor.userId,
      role: actor.role,
      title: question.slice(0, 60),
      messages: [userMsg, botMsg],
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    return newId
  },

  async listConversations(actor: ActorContext) {
    if (isDbConnected()) {
      return await AIConversationModel.find({ userId: actor.userId })
        .select('title role createdAt updatedAt messages')
        .sort({ updatedAt: -1 })
        .limit(30)
        .lean()
    }
    return phase4Store.conversations.filter((c) => c.userId === actor.userId)
  },

  async getConversation(id: string, actor: ActorContext) {
    if (isDbConnected()) {
      const conv = await AIConversationModel.findById(id).lean()
      if (!conv) throw new AppValidationError('Conversation not found.', 404)
      if (String(conv.userId) !== actor.userId && normalizeRole(actor.role) !== 'admin') {
        throw new AppValidationError('Forbidden: You cannot access another user conversation.', 403)
      }
      return conv
    }
    const conv = phase4Store.conversations.find((c) => c.id === id || c._id === id)
    if (!conv) throw new AppValidationError('Conversation not found.', 404)
    if (conv.userId !== actor.userId && normalizeRole(actor.role) !== 'admin') {
      throw new AppValidationError('Forbidden: You cannot access another user conversation.', 403)
    }
    return conv
  },

  async deleteConversation(id: string, actor: ActorContext) {
    if (isDbConnected()) {
      const conv = await AIConversationModel.findById(id)
      if (!conv) throw new AppValidationError('Conversation not found.', 404)
      if (String(conv.userId) !== actor.userId && normalizeRole(actor.role) !== 'admin') {
        throw new AppValidationError('Forbidden: You cannot delete another user conversation.', 403)
      }
      await AIConversationModel.deleteOne({ _id: id })
      return { deleted: true }
    }
    const idx = phase4Store.conversations.findIndex((c) => c.id === id || c._id === id)
    if (idx === -1) throw new AppValidationError('Conversation not found.', 404)
    if (phase4Store.conversations[idx].userId !== actor.userId && normalizeRole(actor.role) !== 'admin') {
      throw new AppValidationError('Forbidden: You cannot delete another user conversation.', 403)
    }
    phase4Store.conversations.splice(idx, 1)
    return { deleted: true }
  },
}
